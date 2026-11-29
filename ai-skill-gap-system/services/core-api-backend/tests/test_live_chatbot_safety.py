"""Isolated unit fixtures; never insert JP/CV or supply operational app data."""
import io,zipfile,unittest
from fastapi import HTTPException
from src.services.live_cv_matching import score_requirements,choose_companies,contains_label,role_family,safe_job_url,job_role_matches
from src.services.live_chatbot import SelectConnection,skill_matches,_catalog_cache
from src.services.cv_original import validate_extract
from src.services.evidence_matcher import validate_rows
from src.routers.cv_analyzer import save_cv_to_database

class LiveChatSafety(unittest.TestCase):
    def test_indexed_alias_boundaries(self):
        _catalog_cache['unit']=({'java':{1},'javascript':{2},'c++':{3},'c#':{4},'mysql':{5},'sql':{6}},{1:{'skill_id':1},2:{'skill_id':2},3:{'skill_id':3},4:{'skill_id':4},5:{'skill_id':5},6:{'skill_id':6}},10)
        self.assertEqual([r['skill_id'] for r in skill_matches('JavaScript có nhu cầu bao nhiêu?',None,'unit')],[2])
        self.assertEqual([r['skill_id'] for r in skill_matches('MySQL',None,'unit')],[5])
        self.assertEqual([r['skill_id'] for r in skill_matches('C++',None,'unit')],[3])
        _catalog_cache.pop('unit')
    def test_weighted_matching_and_canonical_dedup(self):
        req=[{'canonical':'python','skill_id':1,'requirement_level':'required'}, {'canonical':'python','skill_id':2,'requirement_level':'preferred'}, {'canonical':'docker','skill_id':3,'requirement_level':'preferred'}]
        pct,yes,no=score_requirements({'python'},req)
        self.assertEqual(pct,75);self.assertEqual(len(yes),1);self.assertEqual(no[0]['canonical'],'docker')
        self.assertIsNone(score_requirements(set(),[])[0])
        self.assertEqual(score_requirements(set(),req)[0],0)
        self.assertEqual(score_requirements({'python','docker'},req)[0],100)
    def test_two_distinct_companies(self):
        rows=[{'company_id':1,'company_name':'A'}, {'company_id':1,'company_name':'A'}, {'company_id':2,'company_name':' a '}, {'company_id':3,'company_name':'B'}, {'company_id':4,'company_name':'C'}]
        self.assertEqual([x['company_id'] for x in choose_companies(rows)],[1,3])
        self.assertEqual(choose_companies([]),[])
    def test_boundaries_negation_and_aspiration(self):
        self.assertFalse(contains_label('Excellent analytical skills','Excel'))
        self.assertFalse(contains_label('Skills: JavaScript','Java'))
        self.assertFalse(contains_label('Chưa biết Docker','Docker'))
        self.assertFalse(contains_label('Objective: want to learn Python','Python'))
        self.assertTrue(contains_label('Skills: C++, C#, SQL, Python','C++'))
    def test_roles_not_shared_skill_guess(self):
        self.assertEqual(role_family('Backend Developer'),'backend')
        self.assertEqual(role_family('Data Analyst'),'data_analyst')
        self.assertEqual(role_family('QA Software Tester'),'qa')
        self.assertIsNone(role_family('SQL, Excel'))
        self.assertFalse(job_role_matches({'title':'Kỹ Sư QA/QC Dự Án','position_name':'Software Tester','requirements':'Kỹ sư xây dựng'},'qa'))
        self.assertFalse(job_role_matches({'title':'Frontend Developer','position_name':'Backend Developer','requirements':''},'backend'))
    def test_job_url_not_invented_or_private(self):
        self.assertTrue(safe_job_url('https://www.topcv.vn/viec-lam/123'))
        for url in ['javascript:alert(1)','http://127.0.0.1:8000/private','https://topcv.vn.evil.example/jobs','https://user:pass@topcv.vn/job','https://example.com/fake']:
            self.assertFalse(safe_job_url(url))
    def test_select_only_boundary(self):
        for sql in ['UPDATE workers SET province_id=1','INSERT INTO workers VALUES(1)','DROP TABLE jobs','WITH x AS (SELECT 1) DELETE FROM jobs']:
            with self.assertRaises(ValueError):SelectConnection(None).execute(sql)
    def test_no_implicit_save(self):
        result={};save_cv_to_database(object(),result,None);self.assertFalse(result['analytics_persisted'])
    def test_invented_llm_quote_rejected(self):
        rows=validate_rows('Skills: Python',['Docker'],[{'requirement_name':'Docker','result':'supported','quote':'Experienced Docker engineer'}])
        self.assertEqual(rows[0]['result'],'needs_review')
    def test_docx_and_mime_bytes(self):
        content=io.BytesIO()
        with zipfile.ZipFile(content,'w') as z:
            z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Parser fixture Skills Python SQL</w:t></w:r></w:p></w:body></w:document>')
        self.assertIn('Python',validate_extract('qa.docx',content.getvalue())[2])
        with self.assertRaises(HTTPException):validate_extract('qa.pdf',content.getvalue())
        with self.assertRaises(HTTPException):validate_extract('qa.docx',b'not zip')
        with self.assertRaises(HTTPException):validate_extract('qa.txt',b'a'*(5*1024*1024+1))
        with self.assertRaises(HTTPException):validate_extract('qa.exe',b'bad')

if __name__=='__main__':unittest.main(verbosity=2)
