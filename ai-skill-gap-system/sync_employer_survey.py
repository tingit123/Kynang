"""
Script Đồng Bộ Dữ Liệu Khảo Sát Nhu Cầu Tuyển Dụng Doanh Nghiệp từ Google Sheets về MySQL
- Lưu riêng vào file google_employer_responses.csv (chuẩn utf-8-sig mở Excel không lỗi font)
- Đồng bộ vào bảng job_postings trong MySQL Database
- Chống trùng lặp tuyệt đối (dựa vào Response_ID)
- Tự động nạp kỹ năng mới vào skill_catalog và cập nhật chỉ số Demand % và Gap %
"""
import sys
import time
import argparse
from datetime import date
import os
from pathlib import Path
import pymysql
import requests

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


DEFAULT_EMPLOYER_API_URL = os.getenv("EMPLOYER_SHEET_API_URL", "")
CSV_FILE_PATH = os.getenv("EMPLOYER_CSV_PATH", str(Path(__file__).resolve().parent / "google_employer_responses.csv"))


def save_to_employer_csv(raw_data: list):
    """Lưu và đồng bộ dữ liệu vào file riêng google_employer_responses.csv."""
    import pandas as pd
    df_new = pd.DataFrame(raw_data)
    desired_cols = [
        "Response_ID", "Timestamp", "Company_Name", "Region", "Sector",
        "Recruitment_Roles", "Other_Role", "Required_Professional_Skills",
        "Other_Professional_Skill", "Required_Soft_Skills", "Hiring_Quantity", "Notes"
    ]
    for col in desired_cols:
        if col not in df_new.columns:
            df_new[col] = ""

    df_new = df_new[desired_cols]

    if os.path.exists(CSV_FILE_PATH):
        try:
            df_old = pd.read_csv(CSV_FILE_PATH, encoding="utf-8-sig")
            df_combined = pd.concat([df_old, df_new], ignore_index=True)
            df_combined.drop_duplicates(subset=["Response_ID"], keep="last", inplace=True)
        except Exception:
            df_combined = df_new
    else:
        df_combined = df_new

    df_combined.to_csv(CSV_FILE_PATH, index=False, encoding="utf-8-sig")
    print(f"📁 Đã cập nhật file lưu riêng: {CSV_FILE_PATH} (Hiện có {len(df_combined)} doanh nghiệp)")


def sync_employer_survey_data(sheet_url: str, dry_run: bool = False, max_batch: int = 500):
    """Thực hiện chu kỳ đồng bộ khảo sát doanh nghiệp từ Google Sheet về Database."""
    if not sheet_url or not sheet_url.startswith("https://"):
        raise ValueError("URL nguồn khảo sát doanh nghiệp phải là HTTPS hợp lệ (truyền --url hoặc EMPLOYER_SHEET_API_URL).")
    api_url = f"{sheet_url}?action=getData" if "?action=getData" not in sheet_url else sheet_url
    print("\n" + "=" * 60)
    print(f"🏢 BẮT ĐẦU ĐỒNG BỘ KHẢO SÁT DOANH NGHIỆP LÚC {time.strftime('%Y-%m-%d %H:%M:%S')} (dry_run={dry_run}, max_batch={max_batch})")
    print("=" * 60)

    print("📥 Đang kết nối lấy dữ liệu từ Google Sheet...")
    try:
        resp = requests.get(api_url, allow_redirects=True, timeout=20)
        resp.raise_for_status()
        raw_data = resp.json()
    except Exception as e:
        print(f"❌ Không thể lấy dữ liệu từ Google Sheet: {e}")
        return

    if not isinstance(raw_data, list) or len(raw_data) == 0:
        print("ℹ️ Google Sheet Doanh nghiệp hiện chưa có câu trả lời nào.")
        return

    raw_data = raw_data[:max_batch]
    print(f"   ✓ Đã nhận về {len(raw_data)} phản hồi từ doanh nghiệp (giới hạn batch={max_batch}).")

    if dry_run:
        print("🧪 DRY-RUN: Bỏ qua ghi CSV và bỏ qua ghi MySQL.")
        return

    # 1. Lưu ra file CSV riêng
    save_to_employer_csv(raw_data)

    # 2. Kết nối Database
    try:
        conn = pymysql.connect(**_build_db_config())
        cursor = conn.cursor()
    except Exception as e:
        print(f"❌ Không thể kết nối Database MySQL: {e}")
        return

    try:
        # Lấy danh sách Response_ID đã có trong DB
        cursor.execute("SELECT duplicate_hash FROM job_postings WHERE duplicate_hash IS NOT NULL;")
        existing_hashes = set(row[0] for row in cursor.fetchall())

        cursor.execute("SELECT id, LOWER(skill_name) FROM skill_catalog;")
        skill_catalog_map = {row[1]: row[0] for row in cursor.fetchall()}

        new_jobs = 0
        skipped_count = 0
        new_skills_added = 0
        affected_skill_names = set()

        # 3. Duyệt từng phản hồi của doanh nghiệp
        for item in raw_data:
            resp_id = str(item.get("Response_ID") or "").strip()
            company = str(item.get("Company_Name") or "").strip()
            region = str(item.get("Region") or "Cần Thơ").strip()
            sector = str(item.get("Sector") or "Đa ngành").strip()
            roles = str(item.get("Recruitment_Roles") or "").strip()
            other_role = str(item.get("Other_Role") or "").strip()

            title = roles if roles else (other_role if other_role else "Tuyển dụng đa vị trí")

            if not resp_id or not company:
                continue

            # NẾU ĐÃ CÓ -> BỎ QUA ĐỂ CHỐNG TRÙNG
            if resp_id in existing_hashes:
                skipped_count += 1
                continue

            pro_skills = str(item.get("Required_Professional_Skills") or "").split(";")
            soft_skills = str(item.get("Required_Soft_Skills") or "").split(";")
            other_pro_skill = str(item.get("Other_Professional_Skill") or "").strip()

            all_skills = []
            for s in pro_skills + soft_skills:
                clean_s = s.strip()
                if clean_s:
                    all_skills.append(clean_s)
            if other_pro_skill and other_pro_skill not in (".", "-"):
                all_skills.append(other_pro_skill)

            unique_skills = list(dict.fromkeys(all_skills))

            # Nạp kỹ năng mới vào catalog nếu chưa có
            for sk in unique_skills:
                sk_lower = sk.lower()
                affected_skill_names.add(sk_lower)
                if sk_lower not in skill_catalog_map:
                    cursor.execute(
                        """INSERT INTO skill_catalog (skill_name, industry, demand_pct, supply_pct, gap_pct, trend_pct)
                           VALUES (%s, %s, 0.0, 0.0, 0.0, %s);""",
                        (sk, sector, "+0%")
                    )
                    new_sk_id = cursor.lastrowid
                    skill_catalog_map[sk_lower] = new_sk_id
                    new_skills_added += 1

            # Ghép mô tả công việc chứa các kỹ năng
            description = f"Nhu cầu tuyển dụng từ {company}. Vị trí: {title}. Kỹ năng yêu cầu: {', '.join(unique_skills)}."
            hiring_qty = item.get("Hiring_Quantity") or ""
            notes = item.get("Notes") or ""
            if hiring_qty:
                description += f" Số lượng: {hiring_qty} người."
            if notes:
                description += f" Ghi chú: {notes}."

            # Lưu vào bảng job_postings trong Database
            cursor.execute(
                """INSERT INTO job_postings 
                   (title, company, location, industry, description, posted_date, source_platform, duplicate_hash)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s);""",
                (title, company, region, sector, description, date.today(), "Employer Survey", resp_id)
            )
            job_id = cursor.lastrowid
            existing_hashes.add(resp_id)
            new_jobs += 1

            # Lưu vào bảng extracted_skills
            for sk in unique_skills:
                cursor.execute(
                    """INSERT INTO extracted_skills (job_id, skill_name, skill_category, confidence)
                       VALUES (%s, %s, %s, 0.95);""",
                    (job_id, sk, sector)
                )

        conn.commit()

        print(f"📊 KẾT QUẢ ĐỒNG BỘ DOANH NGHIỆP:")
        print(f"   - Bỏ qua (đã có từ trước): {skipped_count} doanh nghiệp")
        print(f"   - Thêm mới thành công:     {new_jobs} tin nhu cầu tuyển dụng")
        if new_skills_added > 0:
            print(f"   - Bổ sung vào catalog:     {new_skills_added} kỹ năng mới")

        # 4. Tự động tính toán lại ma trận Demand % và Gap % nếu có tin mới
        if new_jobs > 0:
            print("📈 Đang tự động cập nhật lại chỉ số Demand % (Nhu cầu thị trường) và Skill Gap %...")
            cursor.execute("SELECT COUNT(*) FROM job_postings;")
            total_jobs_count = cursor.fetchone()[0]

            if total_jobs_count > 0:
                for sk_lower, sk_id in skill_catalog_map.items():
                    if sk_lower in affected_skill_names:
                        cursor.execute(
                            """SELECT COUNT(DISTINCT job_id) FROM extracted_skills 
                               WHERE LOWER(skill_name) = %s;""",
                            (sk_lower,)
                        )
                        demand_jobs = cursor.fetchone()[0]
                        demand_pct = round((demand_jobs / total_jobs_count) * 100, 1)

                        cursor.execute("SELECT supply_pct FROM skill_catalog WHERE id = %s;", (sk_id,))
                        row_sup = cursor.fetchone()
                        supply_pct = float(row_sup[0]) if row_sup and row_sup[0] is not None else 0.0
                        gap_pct = round(demand_pct - supply_pct, 1)

                        cursor.execute(
                            """UPDATE skill_catalog 
                               SET demand_pct = %s, gap_pct = %s 
                               WHERE id = %s;""",
                            (demand_pct, gap_pct, sk_id)
                        )
                conn.commit()
            print(f"   ✓ Đã cập nhật xong chỉ số Nhu Cầu & Gap cho {len(affected_skill_names)} kỹ năng!")
        else:
            print("ℹ️ Không có tin mới. Dữ liệu nhu cầu tuyển dụng đã ở trạng thái mới nhất.")

    except Exception as e:
        conn.rollback()
        print(f"❌ Có lỗi trong quá trình ghi dữ liệu: {e}")
    finally:
        conn.close()

    print("=" * 60)
    print("✅ HOÀN TẤT CHU KỲ ĐỒNG BỘ DOANH NGHIỆP\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Đồng bộ khảo sát Doanh nghiệp từ Google Sheets về MySQL (chạy thủ công có kiểm soát)")
    parser.add_argument("--url", type=str, default=DEFAULT_EMPLOYER_API_URL, help="URL Web App Google Apps Script Doanh nghiệp (HTTPS)")
    parser.add_argument("--interval", type=int, default=30, help="Chu kỳ tự động (phút), mặc định 30")
    parser.add_argument("--once", action="store_true", help="Chỉ chạy 1 lần rồi thoát (khuyến nghị)")
    parser.add_argument("--dry-run", action="store_true", help="Chỉ kiểm tra dữ liệu đầu vào, không ghi CSV/DB")
    parser.add_argument("--max-batch", type=int, default=500, help="Giới hạn tối đa số bản ghi mỗi lần chạy")
    args = parser.parse_args()

    if not args.url or "THAY_THE_LINK_DOANH_NGHIEP_O_DAY" in args.url:
        print("⚠️ CẢNH BÁO: Vui lòng truyền --url HTTPS hoặc đặt biến môi trường EMPLOYER_SHEET_API_URL!")
        sys.exit(1)

    if args.once or args.dry_run:
        sync_employer_survey_data(args.url, dry_run=args.dry_run, max_batch=args.max_batch)
    else:
        print("🚀 DỊCH VỤ ĐỒNG BỘ DOANH NGHIỆP TỰ ĐỘNG KHỞI ĐỘNG...")
        print(f"   - Chu kỳ tự động: Cứ mỗi {args.interval} phút quét một lần (max_batch={args.max_batch}).")
        sync_employer_survey_data(args.url, dry_run=False, max_batch=args.max_batch)
        while True:
            time.sleep(args.interval * 60)
            sync_employer_survey_data(args.url, dry_run=False, max_batch=args.max_batch)
