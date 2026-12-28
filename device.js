// 폰 기능: 화면 켜짐 유지, 소리, 파일 저장.

let lock = null;

// 화면이 꺼지지 않게 한다. 못 하면 false.
export async function keepAwake(on) {
  if (!on) {
    const old = lock;
    lock = null;
    await old?.release().catch(() => {});
    return true;
  }
  if (lock && !lock.released) return true;
  if (!navigator.wakeLock) return false;
  try {
    lock = await navigator.wakeLock.request('screen');
    return true;
  } catch {
    return document.visibilityState !== 'visible'; // 화면이 안 보일 때의 거절은 돌아왔을 때 다시 요청한다.
  }
}

let audio = null;

// 아이폰은 버튼을 누른 순간에만 소리를 준비할 수 있다.
export function prepareSound() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ||= new Audio();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { /* 소리가 없어도 화면으로 알린다. */ }
}

export async function beep() {
  if (!audio) return;
  try {
    if (audio.state !== 'running') await audio.resume();
    for (const at of [0, 0.35, 0.7]) {
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.frequency.value = 880;
      gain.gain.value = 0.5;
      tone.connect(gain).connect(audio.destination);
      tone.start(audio.currentTime + at);
      tone.stop(audio.currentTime + at + 0.2);
    }
  } catch { /* 소리가 없어도 화면으로 알린다. */ }
}

// 저장했으면 true, 사용자가 취소했으면 false.
export async function saveFile(name, text, type = 'application/json') {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false;
      throw error;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
