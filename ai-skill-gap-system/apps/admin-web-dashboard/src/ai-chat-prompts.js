/* Edit chatbot suggestion questions here; answers still come from the live API. */
(() => {
  const prompts = [
    { icon: '📊', label: 'Giải thích biểu đồ', question: 'Giải thích biểu đồ này' },
    { icon: '📈', label: 'Kỹ năng tăng cầu', question: 'Kỹ năng nào đang tăng nhu cầu?' },
    { icon: '🔍', label: 'Điểm bất thường?', question: 'Có điểm bất thường nào không?' },
    { icon: '🎯', label: 'Xu hướng chú ý', question: 'Tôi nên chú ý xu hướng nào?' }
  ];

  function renderPrompts() {
    const container = document.getElementById('aiChatQuickPrompts');
    if (!container) return;
    const buttons = prompts.map(({ icon, label, question }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.cssText = 'background:var(--bg2);border:1px solid rgba(15,163,158,0.25);border-radius:10px;padding:8px 10px;font-size:11px;font-weight:700;color:var(--text);text-align:left;display:flex;align-items:center;justify-content:space-between;cursor:pointer;transition:all 0.15s';
      button.addEventListener('click', () => window.handleSendAIChat(question));
      button.addEventListener('mouseover', () => {
        button.style.borderColor = 'var(--primary)';
        button.style.background = 'var(--primary-glow)';
      });
      button.addEventListener('mouseout', () => {
        button.style.borderColor = 'rgba(15,163,158,0.25)';
        button.style.background = 'var(--bg2)';
      });
      const text = document.createElement('span');
      text.textContent = `${icon} ${label}`;
      const arrow = document.createElement('span');
      arrow.textContent = '➔';
      button.append(text, arrow);
      return button;
    });
    container.replaceChildren(...buttons);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderPrompts, { once: true });
  } else {
    renderPrompts();
  }
})();
