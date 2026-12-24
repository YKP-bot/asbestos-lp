// Only copy a public example after an explicit click. Do not fill in or submit the LP.
if (window.matchMedia('(max-width: 640px)').matches) {
  document.querySelectorAll('.quote-guide details[open]').forEach(item => { item.open = false; });
}
document.querySelectorAll('[data-quote-copy]').forEach(button => {
  const example = button.closest('details');
  const message = example.querySelector('.quote-message');
  const status = example.querySelector('[role="status"]');
  if (!message || !status) return;
  button.hidden = false;
  example.addEventListener('toggle', () => {
    if (!example.open) status.textContent = '';
  });
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(message.textContent);
      status.textContent = 'コピーしました。フォームの「ご相談内容」に貼り付けて編集できます。';
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(message);
      selection?.removeAllRanges();
      selection?.addRange(range);
      status.textContent = '自動でコピーできませんでした。例文を選択してコピーしてください。';
    }
  });
});
