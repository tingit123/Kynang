"""
Script Đồng Bộ Dữ Liệu Khảo Sát Kỹ Năng từ Google Sheets về MySQL Database
- Chống trùng lặp tuyệt đối (dựa trên Participant_ID)
- Tự động nạp kỹ năng mới vào skill_catalog
- Tự động tính toán lại tỷ lệ Nguồn Cung (Supply %) và Skill Gap (%)
- Hỗ trợ chạy 1 lần hoặc chạy tự động lặp lại mỗi 30 phút
"""
import os
import sys
import time
import argparse
from datetime import date
from pathlib import Path
import pymysql
import requests

# Bật hỗ trợ in tiếng Việt trên console Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def _build_db_config() -> dict:
    db_pass = os.getenv("DB_PASS") or os.getenv("MYSQL_PASSWORD") or ""
    if not db_pass:
        raise RuntimeError("Thiếu biến môi trường DB_PASS/MYSQL_PASSWORD (không hardcode mật khẩu trong script).")
    return {
        "host": os.getenv("DB_HOST", "127.0.0.1"),
        "port": int(os.getenv("DB_PORT", "3306")),
        "user": os.getenv("DB_USER") or os.getenv("MYSQL_USER", "skillgap_user"),
        "password": db_pass,
        "database": os.getenv("DB_NAME") or os.getenv("MYSQL_DATABASE", "skill_intelligence"),
        "charset": "utf8mb4",
        "autocommit": False,
    }


DEFAULT_SHEET_API_URL = os.getenv("SURVEY_SHEET_API_URL", "")
CSV_FILE_PATH = os.getenv("SURVEY_CSV_PATH", str(Path(__file__).resolve().parent / "google_survey_responses.csv"))


def save_to_csv_file(raw_data: list):
    """Lưu và đồng bộ dữ liệu vào file riêng google_survey_responses.csv (chuẩn utf-8-sig mở Excel không lỗi font)."""
    import os
    import pandas as pd
    
    # Chuẩn hóa danh sách thành DataFrame
    df_new = pd.DataFrame(raw_data)
    
    # Đảm bảo các cột theo thứ tự chuẩn
    desired_cols = [
        "Participant_ID", "Timestamp", "Full_Name", "Sector",
        "Current_Roles", "Previous_Roles", "Other_Role",
        "Professional_Skills", "Other_Skill", "Soft_Skills"
    ]
    for col in desired_cols:
        if col not in df_new.columns:
            df_new[col] = ""
    
    df_new = df_new[desired_cols]
    
    # Nếu file đã tồn tại, gộp và loại bỏ trùng lặp theo Participant_ID
    if os.path.exists(CSV_FILE_PATH):
        try:
            df_old = pd.read_csv(CSV_FILE_PATH, encoding="utf-8-sig")
            df_combined = pd.concat([df_old, df_new], ignore_index=True)
            df_combined.drop_duplicates(subset=["Participant_ID"], keep="last", inplace=True)
        except Exception:
            df_combined = df_new
    else:
        df_combined = df_new

    df_combined.to_csv(CSV_FILE_PATH, index=False, encoding="utf-8-sig")
    print(f"📁 Đã cập nhật file lưu riêng: {CSV_FILE_PATH} (Hiện có {len(df_combined)} dòng)")



def sync_survey_data(sheet_url: str, dry_run: bool = False, max_batch: int = 500):
    """Thực hiện một chu kỳ đồng bộ dữ liệu từ Google Sheet về MySQL."""
    if not sheet_url or not sheet_url.startswith("https://"):
        raise ValueError("URL nguồn Google Sheet phải là HTTPS hợp lệ (truyền --url hoặc SURVEY_SHEET_API_URL).")
    api_url = f"{sheet_url}?action=getData" if "?action=getData" not in sheet_url else sheet_url
    print("\n" + "=" * 60)
    print(f"🔄 BẮT ĐẦU ĐỒNG BỘ KHẢO SÁT LÚC {time.strftime('%Y-%m-%d %H:%M:%S')} (dry_run={dry_run}, max_batch={max_batch})")
    print("=" * 60)

    # 1. Kéo dữ liệu từ Google Sheet
    print("📥 Đang kết nối lấy dữ liệu từ Google Sheet...")
    try:
        resp = requests.get(api_url, allow_redirects=True, timeout=20)
        resp.raise_for_status()
        raw_data = resp.json()
    except Exception as e:
        print(f"❌ Không thể lấy dữ liệu từ Google Sheet: {e}")
        return

    if not isinstance(raw_data, list) or len(raw_data) == 0:
        print("ℹ️ Google Sheet hiện chưa có câu trả lời nào.")
        return

    raw_data = raw_data[:max_batch]
    print(f"   ✓ Đã nhận về tổng cộng {len(raw_data)} dòng từ Google Sheet (giới hạn batch={max_batch}).")

    if dry_run:
        print("🧪 DRY-RUN: Bỏ qua ghi CSV và bỏ qua ghi MySQL.")
        return

    # 2. Lưu riêng ra file CSV để quản lý độc lập (giống 500_cvs.csv)
    save_to_csv_file(raw_data)

    # 3. Kết nối Database
    try:
        conn = pymysql.connect(**_build_db_config())
        cursor = conn.cursor()
    except Exception as e:
        print(f"❌ Không thể kết nối Database MySQL: {e}")
        return

    try:
        # Lấy danh sách mã Participant_ID đã có trong DB để chống trùng
        cursor.execute("SELECT student_code FROM survey_responses WHERE student_code IS NOT NULL;")
        existing_codes = set(row[0] for row in cursor.fetchall())

        # Lấy từ điển kỹ năng hiện có
        cursor.execute("SELECT id, LOWER(skill_name) FROM skill_catalog;")
        skill_catalog_map = {row[1]: row[0] for row in cursor.fetchall()}

        new_participants = 0
        skipped_count = 0
        new_skills_added = 0
        affected_skill_ids = set()

        # 3. Duyệt từng người trong dữ liệu Google Sheet
        for item in raw_data:
            p_id = str(item.get("Participant_ID") or "").strip()
            full_name = str(item.get("Full_Name") or "").strip()
            sector = str(item.get("Sector") or "Đa ngành").strip()

            if not p_id or not full_name:
                continue

            # NẾU ĐÃ CÓ MÃ NÀY TRONG DATABASE -> BỎ QUA NGAY
            if p_id in existing_codes:
                skipped_count += 1
                continue

            # Bóc tách toàn bộ kỹ năng
            pro_skills = str(item.get("Professional_Skills") or "").split(";")
            soft_skills = str(item.get("Soft_Skills") or "").split(";")
            other_skill = str(item.get("Other_Skill") or "").strip()

            all_skills = []
            for s in pro_skills + soft_skills:
                clean_s = s.strip()
                if clean_s:
                    all_skills.append(clean_s)
            if other_skill and other_skill not in (".", "-"):
                all_skills.append(other_skill)

            unique_skills = list(dict.fromkeys(all_skills))

            # Nạp kỹ năng mới vào skill_catalog nếu chưa có
            person_skill_ids = []
            for sk in unique_skills:
                sk_lower = sk.lower()
                if sk_lower in skill_catalog_map:
                    person_skill_ids.append(skill_catalog_map[sk_lower])
                else:
                    cursor.execute(
                        """INSERT INTO skill_catalog (skill_name, industry, demand_pct, supply_pct, gap_pct, trend_pct)
                           VALUES (%s, %s, 0.0, 0.0, 0.0, %s);""",
                        (sk, sector, "+0%")
                    )
                    new_sk_id = cursor.lastrowid
                    skill_catalog_map[sk_lower] = new_sk_id
                    person_skill_ids.append(new_sk_id)
                    new_skills_added += 1

            # Lưu người tham gia mới vào survey_responses
            cursor.execute(
                """INSERT INTO survey_responses (student_code, full_name, major, completed_at)
                   VALUES (%s, %s, %s, %s);""",
                (p_id, full_name, sector, date.today())
            )
            survey_id = cursor.lastrowid
            existing_codes.add(p_id)
            new_participants += 1

            # Lưu các kỹ năng vào survey_skill_ratings (gán rating = 85 điểm)
            for sk_id in person_skill_ids:
                cursor.execute(
                    """INSERT INTO survey_skill_ratings (survey_id, skill_id, self_rating)
                       VALUES (%s, %s, 85);""",
                    (survey_id, sk_id)
                )
                affected_skill_ids.add(sk_id)

        conn.commit()

        print(f"📊 KẾT QUẢ ĐỒNG BỘ:")
        print(f"   - Bỏ qua (đã có từ trước): {skipped_count} người")
        print(f"   - Thêm mới thành công:     {new_participants} người")
        if new_skills_added > 0:
            print(f"   - Bổ sung vào catalog:     {new_skills_added} kỹ năng mới")

        # 4. Tự động tính toán lại ma trận Supply % và Gap % nếu có người mới
        if new_participants > 0:
            print("📈 Đang tự động tính toán lại chỉ số Supply % và Skill Gap %...")
            cursor.execute("SELECT COUNT(*) FROM survey_responses;")
            total_supply_pool = cursor.fetchone()[0]

            if total_supply_pool > 0:
                # Quét lại toàn bộ kỹ năng bị ảnh hưởng
                for sk_id in affected_skill_ids:
                    cursor.execute(
                        """SELECT COUNT(*) FROM survey_skill_ratings 
                           WHERE skill_id = %s AND self_rating >= 65;""",
                        (sk_id,)
                    )
                    proficient_count = cursor.fetchone()[0]
                    supply_pct = round((proficient_count / total_supply_pool) * 100, 1)

                    cursor.execute("SELECT demand_pct FROM skill_catalog WHERE id = %s;", (sk_id,))
                    row_demand = cursor.fetchone()
                    demand_pct = float(row_demand[0]) if row_demand and row_demand[0] is not None else 0.0
                    gap_pct = round(demand_pct - supply_pct, 1)

                    cursor.execute(
                        """UPDATE skill_catalog 
                           SET supply_pct = %s, gap_pct = %s 
                           WHERE id = %s;""",
                        (supply_pct, gap_pct, sk_id)
                    )
                conn.commit()
            print(f"   ✓ Đã cập nhật xong chỉ số Cung/Cầu cho {len(affected_skill_ids)} kỹ năng!")
        else:
            print("ℹ️ Không có người mới. Dữ liệu đã ở trạng thái mới nhất.")

    except Exception as e:
        conn.rollback()
        print(f"❌ Có lỗi trong quá trình ghi dữ liệu: {e}")
    finally:
        conn.close()

    print("=" * 60)
    print("✅ HOÀN TẤT CHU KỲ ĐỒNG BỘ\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Đồng bộ khảo sát từ Google Sheets về MySQL (chạy thủ công có kiểm soát)")
    parser.add_argument("--url", type=str, default=DEFAULT_SHEET_API_URL, help="URL Web App Google Apps Script (HTTPS)")
    parser.add_argument("--interval", type=int, default=30, help="Chu kỳ tự động (phút), mặc định 30")
    parser.add_argument("--once", action="store_true", help="Chỉ chạy 1 lần rồi thoát (khuyến nghị)")
    parser.add_argument("--dry-run", action="store_true", help="Chỉ kiểm tra dữ liệu đầu vào, không ghi CSV/DB")
    parser.add_argument("--max-batch", type=int, default=500, help="Giới hạn tối đa số bản ghi mỗi lần chạy")
    args = parser.parse_args()

    if not args.url or "THAY_THE_LINK_CUA_BAN_O_DAY" in args.url:
        print("⚠️ CẢNH BÁO: Vui lòng truyền --url HTTPS hoặc đặt biến môi trường SURVEY_SHEET_API_URL!")
        sys.exit(1)

    if args.once or args.dry_run:
        sync_survey_data(args.url, dry_run=args.dry_run, max_batch=args.max_batch)
    else:
        print("🚀 DỊCH VỤ ĐỒNG BỘ TỰ ĐỘNG KHỞI ĐỘNG...")
        print(f"   - Chu kỳ tự động: Cứ mỗi {args.interval} phút quét một lần (max_batch={args.max_batch}).")
        sync_survey_data(args.url, dry_run=False, max_batch=args.max_batch)
        while True:
            time.sleep(args.interval * 60)
            sync_survey_data(args.url, dry_run=False, max_batch=args.max_batch)
