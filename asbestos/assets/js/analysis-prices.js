(() => {
  const box = document.querySelector('#analysis-fee');
  if (!box) return;
  const menu = box.querySelector('#fee-method');
  const count = box.querySelector('#fee-count');
  const controls = box.querySelector('.analysis-fee-controls');
  const result = box.querySelector('#fee-message');
  const caption = box.querySelector('#fee-caption');
  const format = new Intl.NumberFormat('ja-JP');
  const update = () => {
    const digits = count.value.trim().replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    const n = Number(digits);
    const method = menu.selectedOptions[0];
    const valid = /^[0-9]{1,3}$/.test(digits) && n >= 1 && n <= 999;
    count.setAttribute('aria-invalid', String(!valid));
    result.classList.toggle('fee-error', !valid);
    if (!valid) {
      caption.textContent = '検体数をご確認ください';
      result.textContent = '1〜999の整数を入力してください。';
      return;
    }
    const {low,high} = method.dataset;
    caption.textContent = method.textContent + ' ' + n + '検体分（税込）';
    result.textContent = format.format(n * Number(low)) + '〜' + format.format(n * Number(high)) + '円';
  };
  controls.addEventListener('input', update);
  controls.addEventListener('change', update);
  window.addEventListener('pageshow', update);
  update();
  controls.hidden = false;
})();
