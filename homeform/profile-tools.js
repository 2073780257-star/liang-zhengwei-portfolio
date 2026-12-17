/* Profile pictures are resized on-device before being saved or synced. */
(() => {
  const key = 'homeform.avatar.v1';
  const fallback = 'assets/coach-male.png?v=3';
  const valid = value => typeof value === 'string' && value.length < 250000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value);
  const source = () => {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return valid(value) ? value : fallback;
    } catch { return fallback; }
  };
  window.homeformAvatar = {source};
  const dialog = document.createElement('dialog');
  dialog.className = 'avatar-dialog';
  dialog.setAttribute('aria-labelledby','avatarTitle');
  dialog.innerHTML = `<h2 id="avatarTitle">更换头像</h2>
    <p>选择一张图片，系统会在本机裁剪为正方形。登录后头像会随账号同步。</p>
    <input id="avatarFile" type="file" accept="image/*" hidden>
    <div class="avatar-dialog-actions">
      <button type="button" id="chooseAvatar" class="primary">从相册选择</button>
      <button type="button" id="resetAvatar">恢复默认头像</button>
      <button type="button" id="closeAvatar">取消</button>
    </div><p id="avatarMessage" role="status"></p>`;
  document.body.append(dialog);
  const input = dialog.querySelector('#avatarFile');
  const message = dialog.querySelector('#avatarMessage');
  const refresh = () => {
    const image = document.querySelector('.mine-avatar img');
    if (image) image.src = source();
  };
  document.addEventListener('click', event => {
    if (!event.target.closest('#editAvatar, [data-edit-avatar]')) return;
    message.textContent = '';
    dialog.querySelector('#resetAvatar').disabled = source() === fallback;
    dialog.showModal();
  });
  dialog.querySelector('#chooseAvatar').addEventListener('click', () => {
    input.value = '';
    input.click();
  });
  dialog.querySelector('#closeAvatar').addEventListener('click', () => dialog.close());
  dialog.querySelector('#resetAvatar').addEventListener('click', () => {
    localStorage.removeItem(key);
    refresh();
    dialog.close();
    window.homeformToast?.('已恢复默认头像');
  });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      message.textContent = '请选择不超过 10 MB 的图片。';
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      if (!side) throw new Error('图片尺寸无效');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0,0,256,256);
      context.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,256,256);
      const value = canvas.toDataURL('image/jpeg',0.8);
      if (!valid(value)) throw new Error('图片过大');
      localStorage.setItem(key,JSON.stringify(value));
      refresh();
      dialog.close();
      window.homeformToast?.('头像已更新');
    } catch {
      message.textContent = '图片无法读取或保存，请换一张图片重试。';
    } finally {
      URL.revokeObjectURL(url);
      input.value = '';
    }
  });
  window.addEventListener('homeform:cloud-updated',refresh);
})();
