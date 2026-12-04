"""Only replace approved Chatbox ranges; do not touch the restored CV page or microphone."""
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def main():
    p=ROOT/'frontend/admin-web-dashboard/index.html';s=p.read_bytes();nl=b'\r\n' if b'\r\n' in s else b'\n'
    start=s.index(b'let aiChatboxState =');end=s.index(b'function toggleAIChatMicrophone()',start)
    s=s[:start]+b'// Chatbox state and upload logic live in /src/chatbox-cv.js.'+nl+s[end:]
    start=s.index(b'    <!-- Context Indicator Subbar -->');end=s.index(b'  <style>',start)
    mic_start=s.index(b'      <button type="button" id="aiChatMicBtn"',start);mic_end=s.index(b'      </button>',mic_start)+len(b'      </button>')
    mic=s[mic_start:mic_end].decode('utf8').replace('\r\n','\n')
    html='''    <!-- Chatbox conversation and compact CV composer only -->
    <div id="aiChatMessagesContainer" style="flex:1;min-height:0;padding:12px;overflow-y:auto;background:var(--bg);box-sizing:border-box"></div>
    <div id="aiChatQuickPrompts" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:8px 14px;background:var(--bg3);border-top:1px solid var(--border)"></div>
    <div id="aiChatboxTyping" role="status" style="display:none;padding:6px 14px;color:#475569;font-size:11px;flex-shrink:0">Đang xử lý yêu cầu…</div>
    <div class="chatcv-composer">
      <input type="file" id="chatcv-file-input" accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt" onchange="selectChatCV(this)" hidden>
      <div id="chatcv-file-preview" hidden>
        <img id="chatcv-file-image" alt="Ảnh CV đã chọn" hidden>
        <span id="chatcv-file-name"></span>
        <button type="button" onclick="removeChatCV()" aria-label="Bỏ tệp đã chọn">✕</button>
      </div>
      <div class="chatcv-input-row">
        <button type="button" class="chatcv-plus" onclick="document.getElementById('chatcv-file-input').click()" aria-label="Đính kèm CV hoặc ảnh">+</button>
        <input type="text" id="aiChatInputText" maxlength="2000" placeholder="Nhập câu hỏi hoặc yêu cầu AI…" aria-label="Tin nhắn Chatbox"
          style="flex:1;background:var(--bg3);border:1px solid var(--border);border-radius:12px;padding:9px;font-size:12px;color:var(--text);font-family:inherit;outline:none"
          onkeydown="if(event.key==='Enter'&amp;&amp;!event.shiftKey){event.preventDefault();handleSendAIChat();}">
MICROPHONE
        <button type="button" onclick="handleSendAIChat()" aria-label="Gửi tin nhắn" style="width:34px;height:36px;border:0;border-radius:10px;background:var(--primary);color:white;cursor:pointer;flex-shrink:0">➤</button>
      </div>
      <div id="chatcv-status" role="status" aria-live="polite"></div>
    </div>
  </div>

'''.replace('MICROPHONE',mic).encode('utf8').replace(b'\n',nl)
    s=s[:start]+html+s[end:]
    anchor=b'  <script src="/src/ai-chat-prompts.js?v=20261129-v1" defer></script>'
    assert s.count(anchor)==1
    s=s.replace(anchor,anchor+nl+b'  <script src="/src/chatbox-cv.js?v=20261130-v1" defer></script>')
    p.write_bytes(s)
    print('Updated Chatbox ranges only; microphone handler and CV Analyzer untouched')
if __name__=='__main__':main()
