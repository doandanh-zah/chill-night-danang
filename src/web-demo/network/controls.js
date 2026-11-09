// Optional lobby/settings panel owned by S03. S02 chooses the placement/style.
// No polling or microphone access until a user presses a control.
export function mountNetworkControls(container, net, voice) {
  const root = document.createElement('fieldset');
  const legend = document.createElement('legend'); legend.textContent = 'Kết nối và trò chuyện'; root.append(legend);
  const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); root.append(status);
  let disposed = false;
  const actions = [];
  function button(label, action) {
    const el = document.createElement('button'); el.type = 'button'; el.textContent = label;
    const click = async () => { el.disabled = true; try { await action(); } catch { status.textContent = 'Thao tác chưa thành công. Hãy thử lại.'; } finally { if (!disposed) { el.disabled = false; render(); } } };
    el.addEventListener('click', click); actions.push(() => el.removeEventListener('click', click)); root.append(el); return el;
  }
  const errors = { 'permission-denied': 'Mic bị từ chối. Cho phép mic trong cài đặt trình duyệt rồi bấm thử lại.',
    'device-not-found': 'Không tìm thấy mic đã chọn.', 'device-busy': 'Mic đang bận hoặc không mở được.',
    'microphone-disconnected': 'Mic đã ngắt. Chọn thiết bị rồi bật lại.', 'secure-context-required': 'Mic cần trang HTTPS.',
    'ice-refresh-failed': 'Chưa lấy được cấu hình kết nối. Hãy kiểm tra mạng rồi thử lại.',
    'output-selection-unsupported': 'Trình duyệt này dùng loa mặc định của hệ thống.', 'output-selection-failed': 'Chưa đổi được loa.' };
  function render() {
    if (disposed) return;
    const s = voice.status();
    status.textContent = [s.mic === 'requesting' ? 'Đang chờ quyền mic…' : s.mic === 'enabled' ? 'Mic đã sẵn sàng.' : 'Mic chưa bật.',
      `Voice ${s.connected}/${voice.ids.size}.`, errors[s.error] || (s.error ? 'Cần thử lại kết nối âm thanh.' : ''),
      s.playbackBlocked ? 'Trình duyệt đang chặn âm thanh; bấm Nghe âm thanh.' : ''].filter(Boolean).join(' ');
    mute.textContent = s.muted ? 'Mở mic' : 'Tắt mic'; mute.setAttribute('aria-pressed', String(s.muted));
    deafen.textContent = s.deafened ? 'Mở tiếng nhóm' : 'Tắt tiếng nhóm'; deafen.setAttribute('aria-pressed', String(s.deafened));
  }
  button('Bật / thử lại mic', () => voice.enableMic());
  const mute = button('Tắt mic', () => voice.setMuted(!voice.muted));
  const deafen = button('Tắt tiếng nhóm', () => voice.setDeafened(!voice.deafened));
  button('Nghe âm thanh', () => voice.retryPlayback()); button('Kết nối voice lại', () => voice.retry());
  const inputs = document.createElement('select'), outputs = document.createElement('select');
  for (const [text, select] of [['Microphone', inputs], ['Loa / tai nghe', outputs]]) {
    const label = document.createElement('label'); label.append(document.createTextNode(text), select); root.append(label);
  }
  async function populate() {
    const devices = await voice.devices();
    if (disposed) return;
    for (const [select, kind, selected] of [[inputs, 'audioinput', voice.inputDeviceId], [outputs, 'audiooutput', voice.outputDeviceId]]) {
      select.replaceChildren(new Option('Mặc định hệ thống', ''));
      for (const device of devices.filter((d) => d.kind === kind)) if (device.deviceId && device.deviceId !== 'default') select.add(new Option(device.label, device.deviceId));
      select.value = selected; select.disabled = kind === 'audiooutput' && !voice.status().outputSelectionSupported;
    }
  }
  const changeInput = () => voice.setInputDevice(inputs.value).then(render);
  const changeOutput = () => voice.setOutputDevice(outputs.value).then(render);
  inputs.addEventListener('change', changeInput); outputs.addEventListener('change', changeOutput);
  button('Làm mới thiết bị', populate);
  const diagnostics = document.createElement('pre'); diagnostics.setAttribute('aria-label', 'Chẩn đoán kết nối');
  button('Kiểm tra kết nối', async () => { diagnostics.textContent = JSON.stringify({ network: await net.diagnostics(), voice: await voice.diagnostics() }, null, 2); });
  root.append(diagnostics); container.append(root);
  const oldStatus = voice.onStatus, statusHandler = (s) => { oldStatus?.(s); render(); };
  voice.onStatus = statusHandler;
  const off = net.on('status', (s) => { if (!disposed) status.textContent = `Mạng: ${s.phase}${s.code ? ` (${s.code})` : ''}`; });
  populate().catch(() => {}); render();
  return () => {
    disposed = true; off(); for (const remove of actions) remove();
    inputs.removeEventListener('change', changeInput); outputs.removeEventListener('change', changeOutput);
    if (voice.onStatus === statusHandler) voice.onStatus = oldStatus; root.remove();
  };
}
