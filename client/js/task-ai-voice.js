function encodePcmChunksToWav(pcmChunks, inputSampleRate, targetSampleRate = 16000) {
  let totalLength = 0;
  for (const chunk of pcmChunks) totalLength += chunk.length;
  const durationSeconds = inputSampleRate > 0 ? totalLength / inputSampleRate : 0;
  if (totalLength === 0 || durationSeconds < 0.25) {
    return { error: "Recording was too short. Speak clearly for at least a second before stopping." };
  }

  const merged = new Float32Array(totalLength);
  let writePos = 0;
  let maxAbs = 0;
  for (const chunk of pcmChunks) {
    merged.set(chunk, writePos);
    for (let i = 0; i < chunk.length; i += 1) {
      const abs = Math.abs(chunk[i]);
      if (abs > maxAbs) maxAbs = abs;
    }
    writePos += chunk.length;
  }

  if (maxAbs < 0.0015) {
    return { error: "No sound detected from your microphone. Check your browser/Windows mic input and try again." };
  }

  const gainScale = maxAbs < 0.6 ? Math.min(12, 0.75 / maxAbs) : 1;
  const ratio = inputSampleRate / targetSampleRate;
  const outLength = Math.max(1, Math.round(totalLength / ratio));

  const dataLength = outLength * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  function writeStr(offset, str) {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  }

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < outLength; i += 1) {
    const srcIndex = i * ratio;
    const i0 = Math.floor(srcIndex);
    const i1 = Math.min(totalLength - 1, i0 + 1);
    const frac = srcIndex - i0;
    const sample = (merged[i0] * (1 - frac) + merged[i1] * frac) * gainScale;
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return { blob: new Blob([buffer], { type: "audio/wav" }) };
}

function connectTaskVoiceRecorder(button, onRecordingComplete, onError, onStart = null) {
  const defaultMarkup = button.innerHTML;
  const defaultLabel = button.getAttribute("aria-label") || "Record a task request";
  const defaultTitle = button.getAttribute("title") || "Record a task request";
  let recorder = null;
  let mediaStream = null;
  let chunks = [];
  let audioContext = null;
  let sourceNode = null;
  let processorNode = null;
  let gainNode = null;
  let pcmChunks = [];
  let isRecordingPcm = false;
  let discardRecording = false;

  function resetButton() {
    button.disabled = false;
    button.innerHTML = defaultMarkup;
    button.setAttribute("aria-label", defaultLabel);
    button.title = defaultTitle;
    button.setAttribute("aria-pressed", "false");
  }

  function releaseStream() {
    if (processorNode) {
      processorNode.disconnect();
      processorNode.onaudioprocess = null;
      processorNode = null;
    }
    if (sourceNode) {
      sourceNode.disconnect();
      sourceNode = null;
    }
    if (gainNode) {
      gainNode.disconnect();
      gainNode = null;
    }
    if (audioContext) {
      if (typeof audioContext.close === "function") {
        audioContext.close().catch(() => {});
      }
      audioContext = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
    }
  }

  async function finalizePcmRecording() {
    const captured = pcmChunks;
    const rate = audioContext?.sampleRate || 16000;
    const shouldSend = !discardRecording;
    isRecordingPcm = false;
    pcmChunks = [];
    releaseStream();
    resetButton();
    if (!shouldSend) return;
    const encoded = encodePcmChunksToWav(captured, rate, 16000);
    if (!encoded?.blob) {
      onError(new Error(encoded?.error || "Recording was too short or silent. Speak clearly for at least a second before stopping."));
      return;
    }
    try {
      await onRecordingComplete(encoded.blob);
    } catch (error) {
      onError(error);
    }
  }

  button.addEventListener("click", async () => {
    if (isRecordingPcm) {
      discardRecording = false;
      await finalizePcmRecording();
      return;
    }
    if (recorder?.state === "recording") {
      discardRecording = false;
      recorder.stop();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      onError(new Error("Microphone recording requires a supported browser on HTTPS or localhost."));
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx && typeof MediaRecorder === "undefined") {
      onError(new Error("Microphone recording is not supported in this browser."));
      return;
    }

    button.disabled = true;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      discardRecording = false;

      if (AudioCtx) {
        audioContext = new AudioCtx();
        if (audioContext.state === "suspended") {
          await audioContext.resume();
        }
        pcmChunks = [];
        sourceNode = audioContext.createMediaStreamSource(mediaStream);
        processorNode = audioContext.createScriptProcessor(4096, 1, 1);
        gainNode = audioContext.createGain();
        gainNode.gain.value = 0;
        processorNode.onaudioprocess = (event) => {
          if (!isRecordingPcm) return;
          const inputData = event.inputBuffer.getChannelData(0);
          pcmChunks.push(new Float32Array(inputData));
        };
        sourceNode.connect(processorNode);
        processorNode.connect(gainNode);
        gainNode.connect(audioContext.destination);
        isRecordingPcm = true;
      } else {
        chunks = [];
        recorder = new MediaRecorder(mediaStream);
        recorder.addEventListener("dataavailable", (event) => {
          if (event.data.size) chunks.push(event.data);
        });
        recorder.addEventListener("stop", async () => {
          const recording = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          const shouldSend = !discardRecording;
          releaseStream();
          recorder = null;
          chunks = [];
          resetButton();
          if (!shouldSend) return;
          if (!recording.size) {
            onError(new Error("The microphone recording was empty. Please try again."));
            return;
          }
          try {
            await onRecordingComplete(recording);
          } catch (error) {
            onError(error);
          }
        });
        recorder.start(250);
      }

      button.disabled = false;
      button.textContent = "■";
      button.setAttribute("aria-label", "Stop recording");
      button.title = "Stop recording";
      button.setAttribute("aria-pressed", "true");
      if (typeof onStart === "function") onStart();
    } catch (error) {
      isRecordingPcm = false;
      pcmChunks = [];
      releaseStream();
      resetButton();
      onError(error);
    }
  });

  return () => {
    if (isRecordingPcm) {
      discardRecording = true;
      finalizePcmRecording();
    } else if (recorder?.state === "recording") {
      discardRecording = true;
      recorder.stop();
    } else {
      releaseStream();
      resetButton();
    }
  };
}
