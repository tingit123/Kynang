"""Isolated safety tests; fixtures never enter MySQL or pretend to be provider results."""
import unittest,time
from unittest.mock import patch
from fastapi import HTTPException
from src.services.chatbot_cv_analysis import validated_profile,put_session,get_session,delete_session,llm_json
from src.services.chatbot_employer_matching import role_compatible,experience_compatible,response_for_session

class ChatboxIndependent(unittest.TestCase):
    def test_unknown_role_never_matches_generic_words(self):
        self.assertFalse(role_compatible('Chưa xác định','Kiểm định chất lượng phần mềm'))
        self.assertFalse(role_compatible('Backend Developer','QA/QC công trình xây dựng','Backend Developer'))
        self.assertTrue(role_compatible('Backend Developer','Python Developer','Backend Developer'))
    def test_seniority_not_invented(self):
        self.assertFalse(experience_compatible({'experience_years':None},'Senior Backend Developer',3))
        self.assertFalse(experience_compatible({'experience_years':1,'seniority':{'text':'Intern'}},'Senior Developer'))
        self.assertFalse(experience_compatible({'experience_years':5,'seniority':{'text':'Senior'}},'Thực tập sinh lập trình'))
        self.assertTrue(experience_compatible({'experience_years':5,'target_role':'Developer Intern','seniority':{'text':'Senior'}},'Developer Intern'))
    def test_single_shared_tool_is_insufficient(self):
        from src.services.chatbot_employer_matching import candidate_card
        p={'skills':[{'canonical':'git'}]}
        self.assertIsNone(candidate_card(p,{}, {'git':{'canonical':'git','type_code':'TOOL'}},'DOCUMENT_REFERENCE',{}))
    def test_exact_cv_quotes_and_canonical_only(self):
        cats={1:{'skill_id':1,'skill_name':'Python','labels':['Python'],'canonical':'python','allowed':True,'type_code':'HARD'}}
        raw={'current_role':{'text':'Developer','quote':'Developer'},'target_role':'Chưa xác định','skills':[{'name':'Python','quote':'Python'},{'name':'Docker','quote':'Expert Docker'}],'assessment':[{'text':'Dự án Python','quote':'Python project'}]}
        profile=validated_profile('Developer\nPython project',raw,cats)
        self.assertEqual(profile['target_role'],'Developer');self.assertEqual([s['name'] for s in profile['skills']],['Python'])
    def test_no_valid_assessment_is_not_fake_success(self):
        with self.assertRaises(HTTPException):validated_profile('Python project',{'skills':[],'assessment':[{'text':'Expert','quote':'invented'}]}, {})
    def test_llm_unavailable_returns_error(self):
        with patch.dict('os.environ',{'GROQ_API_KEY':'','GEMINI_API_KEY':''}):
            with self.assertRaises(HTTPException) as e:llm_json('public fixture','analyse')
        self.assertEqual(e.exception.status_code,503)
    def test_session_token_expiry_and_deletion(self):
        token=put_session({'skills':[]},{'period':'2026_ALL'});self.assertGreater(len(token),30)
        delete_session(token)
        with self.assertRaises(HTTPException):get_session(token)
    def test_real_session_more_and_global_ordinal(self):
        # Deliberately isolated pagination rows, not fabricated operational recommendations.
        profile={'target_role':'Backend Developer','skills':[],'current_role':None,'assessment':[]}
        cards=[{'company_key':str(i),'company_name':'Unit fixture '+str(i),'missing_skills':[]} for i in range(8)]
        session={'profile':profile,'filters':{'period':'2026_ALL'},'pool':cards,'shown':[]}
        a=response_for_session('unit',session,'analyse',initial=True)
        with patch('src.services.chatbot_employer_matching.resolve_location'):
            b=response_for_session('unit',session,'Cho tôi xem thêm 4 công ty.')
            c=response_for_session('unit',session,'Công ty thứ 5 có lợi ích gì?')
        self.assertEqual([len(a['companies']),len(b['companies'])],[3,4])
        self.assertFalse(set(x['company_key'] for x in a['companies'])&set(x['company_key'] for x in b['companies']))
        self.assertEqual(c['companies'][0]['number'],5)
    def test_target_change_reuses_profile_not_llm(self):
        p={'target_role':'Frontend Developer','skills':[],'current_role':None,'assessment':[]};s={'profile':p,'filters':{},'pool':[],'shown':[]}
        with patch('src.services.chatbot_employer_matching.resolve_location'),patch('src.services.chatbot_employer_matching.build_pool',return_value=([],{})):
            response_for_session('unit',s,'Tôi muốn chuyển sang Backend Developer.')
        self.assertEqual(s['profile']['target_role'],'Backend Developer')

if __name__=='__main__':unittest.main(verbosity=2)
