"""Dashboard display edits only; preserve CV code and all input/statistics values."""
from pathlib import Path
import re,hashlib,json
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'outputs/dashboard_presentation_20261130';FILE=ROOT/'frontend/admin-web-dashboard/index.html'
def main():
    old=(OUT/'index.html.before').read_bytes();assert FILE.read_bytes()==old,'Unexpected intervening edits; do not overwrite'
    s=old.decode('utf8').replace('\r\n','\n')
    cv_html=s[s.index('      <div class="page" id="page-cv-upload">'):s.index('      <div class="page" id="page-workers">')]
    cv_start=s.index('    function initCvUpload()');cv_end=s.index('    let industryTop10ChartInst',cv_start);cv_js=s[cv_start:cv_end]
    (OUT/'protected_cv_precise_before.json').write_text(json.dumps({'cv_html':hashlib.sha256(cv_html.encode()).hexdigest(),'cv_js':hashlib.sha256(cv_js.encode()).hexdigest(),'scope_note':'The earlier broad JS slice also included Dashboard chart functions. This precise slice is derived from immutable index.html.before and ends before industryTop10ChartInst, not from edited code.'},indent=2),encoding='utf8')
    anchor='  <script src="/src/chatbox-cv.js?v=20261130-v1" defer></script>'
    s=s.replace(anchor,anchor+'\n  <script src="/src/dashboard-presentation.js?v=20261130-v1"></script>',1)
    intro='Skill Lens Lab giúp khám phá nhu cầu tuyển dụng, nguồn cung kỹ năng và xu hướng việc làm theo ngành nghề, địa bàn và thời gian.'
    s=re.sub(r'(<p class="page-sub" id="dashboardSubtitleText">).*?(</p>)',lambda m:m[1]+intro+m[2],s,count=1)
    s=re.sub(r'              <div style="display:flex;align-items:center;margin-left:auto;gap:10px">\n                <div id="overviewDataProvenanceBadge".*?\n              </div>\n','',s,count=1,flags=re.S)
    s=re.sub(r'                    <button type="button" id="toggleMethodNoteBtn".*?</button>\n','',s,count=1,flags=re.S)
    s=re.sub(r'                  <div id="methodNotePanel".*?</div>\n','',s,count=1,flags=re.S)
    s=s.replace('Đối sánh trực tiếp giữa Nhu cầu tuyển dụng thực tế, Nguồn cung lao động và Chênh lệch thiếu hụt (Gap)','Nhu cầu, nguồn cung và chênh lệch của thị trường')
    s=s.replace('Đối sánh trực tiếp Nhu cầu tuyển dụng, Nguồn cung lao động và Chênh lệch thiếu hụt (Gap)','Nhu cầu, nguồn cung và chênh lệch của thị trường')
    s=s.replace('                + Từ TopCV','                Từ TopCV')
    s=s.replace('* Số liệu theo kỳ và địa bàn đang chọn; dữ liệu 2025 là dữ liệu mô phỏng năm 2025, tách biệt crawler 2026.','Số liệu theo kỳ và địa bàn đang chọn.')
    s=s.replace('<div style="font-size:12.5px;color:#64748b;margin-top:5px;font-weight:500">\n                  Nhu cầu, nguồn cung và chênh lệch của thị trường','<div id="industryMarketSubtitle" style="font-size:12.5px;color:#64748b;margin-top:5px;font-weight:500">\n                  Nhu cầu, nguồn cung và chênh lệch của thị trường')
    a=s.index('      if (kpiJobsSubEl) {',s.index("const kpiJobsSubEl = document.getElementById('exploreKpiJobsSub')"));b=s.index('      if (kpiMissingSubEl)',a)
    s=s[:a]+"      if (kpiJobsSubEl) kpiJobsSubEl.textContent = dashboardRecruitmentCaption(window.liveDashboardData, currentGlobalQuarter, isLiveMode);\n"+s[b:]
    a=s.index("      const chartSourceNotice = document.getElementById('industryBarChartBadge')");b=s.index('      // 4. Render Row 3:',a)
    s=s[:a]+"      const chartSourceNotice = document.getElementById('industryMarketSubtitle');\n      if (chartSourceNotice) chartSourceNotice.textContent = dashboardMarketSubtitle(currentGlobalQuarter);\n"+s[b:]
    a=s.index('      const modeTitle = window.liveDashboardData?.skill_enrichment?.has_simulated_links');b=s.index('      if (exploreSkillsShowAll)',a)
    s=s[:a]+"      const modeTitle = 'Kỹ Năng';\n"+s[b:]
    a=s.index('      // Cập nhật Provenance Badge');b=s.index('      // 1. Cập nhật tất cả badge',a);s=s[:a]+s[b:]
    a=s.index('      if (subTitleEl) {',s.index('    async function applyGlobalLocationQuarterUpdate()'));b=s.index('      // 2. Cập nhật 4 thẻ KPI',a)
    s=s[:a]+"      if (subTitleEl) subTitleEl.textContent = DASHBOARD_PRODUCT_INTRO;\n\n"+s[b:]
    a=s.index('      if (kpiJobsSub) {',s.index('    async function applyGlobalLocationQuarterUpdate()'));b=s.index('      if (kpiCvsSub)',a)
    s=s[:a]+"      if (kpiJobsSub) kpiJobsSub.textContent = dashboardRecruitmentCaption(data, periodKey);\n"+s[b:]
    s=s.replace("const notice = avail.partial_notice || avail.empty_message || '';","const notice = dashboardAvailabilityText(avail);")
    s=s.replace('noticeEl.textContent = `⚠️ ${avail.partial_notice}`;',"noticeEl.textContent = dashboardAvailabilityText(avail);")
    s=s.replace("opt.title = 'Địa bàn CV được phân bổ ước tính (PROPOSED_ESTIMATE), không phải nơi cư trú đã xác minh.';","opt.title = 'Địa bàn CV mang tính tham khảo.';")
    a=s.index('          notice.textContent = data.notice +');b=s.index('\n        }',a)
    s=s[:a]+"          notice.textContent = data.status === 'MISSING_COMPANY_IDENTITY' ? 'Chưa đủ thông tin doanh nghiệp để xếp hạng.' : '';"+s[b:]
    replacements={
      'Dữ liệu lịch sử synthetic/tái dựng 2025 không có tên doanh nghiệp; chưa đủ dữ liệu để xếp hạng.':'Chưa đủ thông tin doanh nghiệp năm 2025 để xếp hạng.',
      'Nguồn dữ liệu không khả dụng; không thay bằng số liệu mô phỏng.':'Chưa truy cập được dữ liệu. Vui lòng thử lại.',
      '2025 — Dữ liệu mô phỏng năm 2025 (3.000 JP)':'2025 — Số liệu tham khảo (3.000 JP)',
      'Dữ liệu crawler 3NF là kỳ khảo sát thực tế gần nhất, chưa có chuỗi thời gian nhiều quý.':'Chưa đủ dữ liệu để hiển thị xu hướng qua nhiều quý.',
      'Quy trình mô phỏng dựa trên kiến trúc hệ thống thực tế nhằm mục đích giáo dục thực chiến.':'Bài thực hành dựa trên kiến trúc hệ thống nhằm hỗ trợ học tập.',
      'Mock Interview) mô phỏng các tập đoàn công nghệ lớn':'Mock Interview) theo tình huống tuyển dụng của doanh nghiệp công nghệ',
      'Quản lý lịch sử phiên bản mã nguồn':'Quản lý các phiên bản mã nguồn','các tình huống thực tế mô phỏng':'các tình huống thực hành',
      'văn hóa, lịch sử và sinh thái':'văn hóa, di sản và sinh thái','Mô phỏng chuỗi cung ứng':'Thực hành tình huống chuỗi cung ứng',
      'tồn kho, lịch sử đơn hàng':'tồn kho, các đơn hàng','trong lịch sử kinh tế':'qua các giai đoạn kinh tế',
      'dự án thực chiến mô phỏng môi trường doanh nghiệp':'dự án thực hành theo tình huống doanh nghiệp'}
    for before,after in replacements.items():s=s.replace(before,after)
    for name,instance,scope in [('renderIndustryTop10Chart','industryTop10ChartInst','industry'),('renderAdminIndustryChart','adminIndustryTop10ChartInst','admin'),('renderEmployerMarketSkillsTab','empIndustryTop10ChartInst','employer')]:
        start=s.index('    function '+name+'(');nextfun=re.search(r'^    (?:async )?function ',s[start+10:],re.M);end=start+10+nextfun.start() if nextfun else len(s)
        block=s[start:end];close=block.rfind('\n    }');assert close>=0
        block=block[:close]+f"\n      dashboardOrientSkillChart({instance}, '{scope}');"+block[close:];s=s[:start]+block+s[end:]
    assert cv_html in s and cv_js in s,'CV content changed; refusing write'
    FILE.write_bytes(s.replace('\n','\r\n').encode('utf8'));print('Display-only Dashboard edits applied; exact CV source preserved')
if __name__=='__main__':main()
