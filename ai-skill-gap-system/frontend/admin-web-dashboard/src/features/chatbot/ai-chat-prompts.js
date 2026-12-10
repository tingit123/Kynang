/* Edit chatbot suggestion questions here; answers still come from the live API. */
(() => {
  const prompts = [
    { label: 'Giải thích biểu đồ', question: 'Giải thích biểu đồ này' },
    { label: 'Kỹ năng tăng cầu', question: 'Kỹ năng nào đang tăng nhu cầu?' },
    { label: 'Xu hướng chú ý', question: 'Tôi nên chú ý xu hướng nào?' },
    { label: 'Nên học gì trước?', question: 'Tôi nên ưu tiên học những kỹ năng nào trước?' }
  ];

  function renderPrompts() {
    const container = document.getElementById('aiChatQuickPrompts');
    if (!container) return;
    const buttons = prompts.map(({ label, question }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        if (!window.aiChatboxState?.isTyping && !window.aiChatboxState?.isStreaming) {
          window.handleSendAIChat(question);
        }
      });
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
