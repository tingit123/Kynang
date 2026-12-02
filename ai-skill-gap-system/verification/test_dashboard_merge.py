"""Regression checks for moving the existing industry analysis, without DB access."""
from collections import Counter
from pathlib import Path
import unittest
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / 'frontend/admin-web-dashboard/index.html'


class DashboardMergeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = HTML.read_text(encoding='utf8')
        cls.soup = BeautifulSoup(cls.source, 'html.parser')
        cls.dashboard = cls.soup.select_one('#page-dashboard')

    def test_single_page_and_toolbar(self):
        self.assertIsNone(self.soup.select_one('#page-industry'))
        self.assertIsNone(self.soup.select_one('#nav-industry'))
        self.assertIsNone(self.soup.select_one('#pubNavIndustry'))
        self.assertEqual([e['id'] for e in self.dashboard.select('select')],
                         ['publicLocationSelect', 'publicQuarterSelect'])

    def test_order_and_preserved_dashboard_sections(self):
        sections = [e.get('id') for e in self.dashboard.find_all(recursive=False)]
        self.assertLess(sections.index('dashboardIndustryAnalysis'), sections.index('overviewIndustryDistribution'))
        self.assertLess(sections.index('overviewIndustryDistribution'), sections.index('cardYearShiftTrend'))
        if 'employerRankingsCard' in sections:
            self.assertLess(sections.index('overviewIndustryDistribution'),sections.index('employerRankingsCard'))
            self.assertLess(sections.index('employerRankingsCard'),sections.index('cardYearShiftTrend'))
        self.assertIsNotNone(self.dashboard.select_one('#industryPieChart'))
        self.assertIsNotNone(self.dashboard.select_one('#dashboardKpiGrid'))
        self.assertIsNone(self.dashboard.select_one('#overviewGapChart'))

    def test_all_existing_analysis_controls_moved_once(self):
        analysis = self.dashboard.select_one('#dashboardIndustryAnalysis')
        for ident in ['exploreIndustryPills','industrySkillFilterPills','exploreKpiJobs',
                      'exploreKpiSalary','exploreKpiMissing','industryTop10BarChart',
                      'exploreUnifiedSkillsTableBody','btnToggleIndustrySkillsInline',
                      'btnExploreViewAllSkills']:
            self.assertEqual(len(analysis.select('#'+ident)),1,ident)
        self.assertIn('openMarketDetailModal()',str(analysis))
        self.assertEqual(len(analysis.select('thead th')),7)
        self.assertIsNotNone(self.soup.select_one('#marketDetailModal'))
        self.assertIsNotNone(self.soup.select_one('#courseModal'))

    def test_no_duplicate_ids_and_export_uses_live_page(self):
        counts=Counter(e['id'] for e in self.soup.select('[id]'))
        self.assertEqual([k for k,v in counts.items() if v>1],[])
        self.assertEqual(self.dashboard.select_one('.page-header button')['onclick'],'exportDashboardReport()')
        self.assertIn('window.print()',self.source)
        self.assertNotIn('Đang xuất báo cáo PDF...',str(self.dashboard))


if __name__=='__main__': unittest.main()
