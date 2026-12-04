"""Extract the user's actual DOCX into a provenance-labelled Chatbox reference asset."""
import json,hashlib,zipfile,xml.etree.ElementTree as E
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SOURCE=Path(r'C:\Users\ADmin\Downloads\Danh_Sach_Khao_Sat_Skill_IT_Va_Cong_Ty_Tuyen_Dung_Da_Nang.docx')
def main():
    data=SOURCE.read_bytes();ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
    with zipfile.ZipFile(SOURCE) as z:
        doc=E.fromstring(z.read('word/document.xml'));rels=E.fromstring(z.read('word/_rels/document.xml.rels'))
        urls={r.attrib['Id']:r.attrib['Target'] for r in rels if r.attrib.get('Type','').endswith('/hyperlink')}
        table=doc.findall('.//w:tbl',ns)[0];rows=[]
        for row in table.findall('w:tr',ns)[1:]:
            cells=row.findall('w:tc',ns)
            if len(cells)!=5:continue
            texts=[' | '.join(''.join(t.text or '' for t in p.findall('.//w:t',ns)) for p in c.findall('w:p',ns)).strip() for c in cells]
            links=[urls[h.attrib['{'+ns['r']+'}id']] for h in cells[4].findall('.//w:hyperlink',ns) if h.attrib.get('{'+ns['r']+'}id') in urls]
            rows.append({'row_id':texts[0],'role':texts[1],'skills':texts[2],'company':texts[3].split(' | ')[0],'urls':links})
    assert len(rows)==122 and len({u for r in rows for u in r['urls']})==122
    payload={'source_filename':SOURCE.name,'source_sha256':hashlib.sha256(data).hexdigest(),'status':'DOCUMENT_REFERENCE_UNVERIFIED_CURRENT_RECRUITMENT','rows':rows}
    target=ROOT/'backend/core-api-backend/src/static/chatbot/danang_employers.json';target.parent.mkdir(parents=True,exist_ok=True);target.write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf8')
    (ROOT/'outputs/chatbox_cv_employer_matching/document_source_receipt.json').write_text(json.dumps({k:v for k,v in payload.items() if k!='rows'}|{'rows':len(rows)},ensure_ascii=False,indent=2),encoding='utf8')
    print('Extracted 122 actual reference rows; no MySQL writes')
if __name__=='__main__':main()
