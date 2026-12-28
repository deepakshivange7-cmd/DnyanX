(function(){
  if(window.__dxLiveInit) return; window.__dxLiveInit = true;
  const fab = document.getElementById('dxLiveFab');
  const modal = document.getElementById('dxLiveModal');
  const statusEl = document.getElementById('dxLiveStatus');
  const orb = document.getElementById('dxLiveOrb');
  const logEl = document.getElementById('dxLiveLog');
  const micBtn = document.getElementById('dxLiveMic');
  const camBtn = document.getElementById('dxLiveCam');
  const flipBtn = document.getElementById('dxLiveFlip');
  const snapBtn = document.getElementById('dxLiveSnap');
  const endBtn = document.getElementById('dxLiveEnd');
  const closeBtn = document.getElementById('dxLiveClose');
  const camWrap = document.getElementById('dxLiveCamWrap');
  const video = document.getElementById('dxLiveVideo');

  let lang = 'en-IN', active = false, camStream = null, facing = 'environment', recog = null, liveHist = [], busy = false;

  function setState(st, label){
    orb.className = st || '';
    statusEl.textContent = label;
  }
  function addLog(cls, txt){
    const d = document.createElement('div');
    d.className = cls; d.textContent = txt;
    logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight;
  }
  function cleanForSpeech(t){
    return (t||'').replace(/```[\s\S]*?```/g,' code block ').replace(/[*_`#>~|]/g,' ').replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim();
  }
  function snapFrame(){
    if(!camStream || !video.videoWidth) return null;
    const c = document.createElement('canvas');
    const maxW = 768, scale = Math.min(1, maxW / video.videoWidth);
    c.width = Math.round(video.videoWidth * scale);
    c.height = Math.round(video.videoHeight * scale);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.78).split(',')[1];
  }
  function speakOut(text, onDone){
    try{ window.speechSynthesis.cancel(); }catch(e){}
    const clean = cleanForSpeech(text);
    if(!clean || !('speechSynthesis' in window)){ if(onDone) onDone(); return; }
    setState('speak', 'Speaking...');
    const u = new SpeechSynthesisUtterance(clean.slice(0, 700));
    u.lang = /[\u0900-\u097F]/.test(clean) ? 'mr-IN' : 'en-IN'; u.rate = 1.03;
    u.onend = ()=>{ setState('', 'Ready'); if(onDone) onDone(); };
    u.onerror = ()=>{ setState('', 'Ready'); if(onDone) onDone(); };
    window.speechSynthesis.speak(u);
  }
  async function askLive(userText){
    if(busy || !userText.trim()) return;
    busy = true;
    addLog('dxl-u', 'You: ' + userText);
    setState('think', 'Thinking...');
    const frame = snapFrame();
    const voicePrompt = userText + ' (Reply concisely in 2-4 natural spoken sentences, matching my language.)';
    try{
      const res = await fetch('/api/ai_chat_engine', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          prompt: voicePrompt,
          model: 'gemini-helium',
          stream: false,
          history: liveHist.slice(-6),
          image_b64: frame,
          image_mime: frame ? 'image/jpeg' : null
        })
      });
      const data = await res.json();
      const reply = (data.text || data.reply || data.error || 'Sorry, please try again.').trim();
      liveHist.push({role:'user', text:userText}, {role:'model', text:reply});
      if(window.__dxSaveLiveTurn) window.__dxSaveLiveTurn(userText, reply);
      addLog('dxl-a', 'DnyanX: ' + reply);
      busy = false;
      speakOut(reply, ()=>{ if(active) startListen(); });
    }catch(err){
      busy = false;
      addLog('dxl-a', 'DnyanX: Network issue, please try again.');
      setState('', 'Ready');
    }
  }
  function startListen(){
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if(!SR){ addLog('dxl-a', 'Voice input works best in Chrome/Edge.'); return; }
    try{ if(recog) recog.abort(); }catch(e){}
    recog = new SR();
    recog.lang = lang; recog.interimResults = false; recog.continuous = false;
    setState('listen', 'Listening...');
    recog.onresult = (e)=>{
      const tr = (e.results[0] && e.results[0][0]) ? e.results[0][0].transcript : '';
      if(tr) askLive(tr);
    };
    recog.onerror = ()=>{ if(active && !busy) setState('', 'Tap Mic'); };
    recog.onend = ()=>{ if(!busy && orb.className === 'listen') setState('', 'Ready'); };
    try{ recog.start(); }catch(e){}
  }
  async function startCam(){
    stopCam();
    try{
      const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:facing}, audio:false});
      if(!modal.classList.contains('open')){
        stream.getTracks().forEach(t=>t.stop());
        return;
      }
      camStream = stream;
      video.srcObject = camStream;
      camWrap.classList.add('on');
      orb.style.display = 'none';
      camBtn.classList.add('cam-on');
      camBtn.textContent = '📹 Cam On';
      flipBtn.style.display = '';
      snapBtn.style.display = '';
    }catch(e){
      addLog('dxl-a', 'Camera permission denied or unavailable.');
    }
  }
  function stopCam(){
    if(camStream){ camStream.getTracks().forEach(t=>t.stop()); camStream = null; }
    video.srcObject = null;
    camWrap.classList.remove('on');
    orb.style.display = '';
    camBtn.classList.remove('cam-on');
    camBtn.textContent = '📹 Camera';
    flipBtn.style.display = 'none';
    snapBtn.style.display = 'none';
  }
  function closeAll(){
    active = false; busy = false;
    try{ if(recog) recog.abort(); }catch(e){}
    try{ window.speechSynthesis.cancel(); }catch(e){}
    stopCam();
    micBtn.classList.remove('mic-on'); micBtn.textContent = '🎙️ Start Talk';
    setState('', 'Ready');
    modal.classList.remove('open');
  }

  document.querySelectorAll('.dxl-lang').forEach(b=>{
    if(!b.dataset.lang) return;
    b.onclick = ()=>{
      document.querySelectorAll('.dxl-lang[data-lang]').forEach(x=>x.classList.remove('on'));
      b.classList.add('on'); lang = b.dataset.lang;
      if(active && !busy) startListen();
    };
  });
  fab.onclick = ()=>{ modal.classList.add('open'); };
  micBtn.onclick = ()=>{
    try{ window.speechSynthesis.cancel(); }catch(e){}
    if(active){
      active = false;
      try{ if(recog) recog.abort(); }catch(e){}
      micBtn.classList.remove('mic-on'); micBtn.textContent = '🎙️ Start Talk';
      setState('', 'Paused');
    }else{
      active = true;
      micBtn.classList.add('mic-on'); micBtn.textContent = '⏹️ Listening';
      startListen();
    }
  };
  camBtn.onclick = ()=>{ if(camStream) stopCam(); else startCam(); };
  flipBtn.onclick = ()=>{ facing = (facing === 'environment') ? 'user' : 'environment'; startCam(); };
  snapBtn.onclick = ()=>{ askLive('Describe clearly what you see in front of the camera and help me with it.'); };
  endBtn.onclick = closeAll;
  closeBtn.onclick = closeAll;
})();

(function(){
  if(window.__dxDuplexInit) return; window.__dxDuplexInit = true;
  const dBtn = document.getElementById('dxLiveDuplex');
  const endBtn = document.getElementById('dxLiveEnd');
  const closeBtn = document.getElementById('dxLiveClose');
  const statusEl = document.getElementById('dxLiveStatus');
  const orb = document.getElementById('dxLiveOrb');
  const logEl = document.getElementById('dxLiveLog');
  const video = document.getElementById('dxLiveVideo');
  if(!dBtn) return;

  let ws = null, micStream = null, inCtx = null, outCtx = null, proc = null, camTimer = null, nextPlay = 0, running = false;

  function log(t){
    const d = document.createElement('div'); d.className = 'dxl-a'; d.textContent = t;
    logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight;
  }
  function b64FromBytes(u8){
    let s = ''; for(let i=0;i<u8.length;i++) s += String.fromCharCode(u8[i]);
    return btoa(s);
  }
  function downsampleTo16k(buf, inRate){
    if(inRate === 16000) return buf;
    const ratio = inRate / 16000, len = Math.floor(buf.length / ratio);
    const out = new Float32Array(len);
    for(let i=0;i<len;i++){
      const start = Math.floor(i * ratio);
      const end = Math.min(buf.length, Math.floor((i + 1) * ratio));
      let sum = 0, cnt = 0;
      for(let j=start;j<end;j++){ sum += buf[j]; cnt++; }
      out[i] = cnt ? (sum / cnt) : buf[start];
    }
    return out;
  }
  function playPcm24k(b64){
    if(!outCtx || !b64) return;
    try{
      const bin = atob(b64), len = Math.floor(bin.length / 2);
      if(!len) return;
      const f32 = new Float32Array(len);
      for(let i=0;i<len;i++){
        let v = (bin.charCodeAt(i*2) | (bin.charCodeAt(i*2+1) << 8));
        if(v >= 32768) v -= 65536;
        f32[i] = v / 32768;
      }
      if(outCtx.state === 'suspended') outCtx.resume().catch(()=>{});
      const ab = outCtx.createBuffer(1, len, 24000);
      ab.copyToChannel(f32, 0);
      const src = outCtx.createBufferSource();
      src.buffer = ab; src.connect(outCtx.destination);
      const now = outCtx.currentTime;
      if(nextPlay < now) nextPlay = now + 0.04;
      src.start(nextPlay);
      nextPlay += ab.duration;
      orb.className = 'speak'; statusEl.textContent = 'Duplex Speaking';
    }catch(e){}
  }
  function stopDuplex(){
    const uPend = (window.__dxDupU || '').trim(), aPend = (window.__dxDupA || '').trim();
    window.__dxDupU = ''; window.__dxDupA = '';
    if((uPend || aPend) && window.__dxSaveLiveTurn){ window.__dxSaveLiveTurn(uPend || 'Voice call', aPend || '(Voice reply)'); }
    running = false;
    if(camTimer){ clearInterval(camTimer); camTimer = null; }
    try{ if(proc) proc.disconnect(); }catch(e){}
    try{ if(inCtx) inCtx.close(); }catch(e){}
    try{ if(outCtx) outCtx.close(); }catch(e){}
    try{ if(micStream) micStream.getTracks().forEach(t=>t.stop()); }catch(e){}
    try{ if(ws) ws.close(); }catch(e){}
    ws = null; micStream = null; inCtx = null; outCtx = null; proc = null; nextPlay = 0;
    dBtn.classList.remove('mic-on'); dBtn.textContent = '⚡ Duplex Call';
    orb.className = ''; statusEl.textContent = 'Ready';
  }
  async function startDuplex(){
    stopDuplex();
    running = true;
    dBtn.classList.add('mic-on'); dBtn.textContent = '⏹️ End Duplex';
    orb.className = 'think'; statusEl.textContent = 'Connecting...';
    try{
      const r = await fetch('/api/live_voice_session', {method:'POST'});
      const tok = await r.json();
      if(!running) return;
      if(!r.ok || !tok.ws_url) throw new Error(tok.error || 'Token failed');
      const stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}, video:false});
      if(!running){ stream.getTracks().forEach(t=>t.stop()); return; }
      micStream = stream;
      try{ inCtx = new (window.AudioContext || window.webkitAudioContext)({sampleRate:16000}); }catch(e){ inCtx = new (window.AudioContext || window.webkitAudioContext)(); }
      outCtx = new (window.AudioContext || window.webkitAudioContext)({sampleRate:24000});
      if(inCtx.state === 'suspended') inCtx.resume().catch(()=>{});
      if(outCtx.state === 'suspended') outCtx.resume().catch(()=>{});
      ws = new WebSocket(tok.ws_url);
      ws.onopen = ()=>{
        if(!running){ try{ ws.close(); }catch(e){} return; }
        ws.send(JSON.stringify({
          setup: {
            model: tok.model || 'models/gemini-4-live',
            generationConfig: { responseModalities: ['AUDIO'] },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: {
              parts: [{ text: 'You are DnyanX Live, a fast real-time voice and camera assistant founded by Deepak Pandhari Shivange in Pune, India. The user is in India speaking Indian English, Marathi, or Hindi. Always match their language (English, Marathi, or Hindi) and interpret news, places, and acronyms in Indian/Maharashtra context first (e.g., Indian news, MNS = Maharashtra Navnirman Sena). Keep replies natural and concise (2-3 spoken sentences). If audio is noisy or unclear, ask them to repeat instead of guessing.' }]
            }
          }
        }));
      };
      ws.onmessage = async (ev)=>{
        if(!running) return;
        const raw = (ev.data instanceof Blob) ? await ev.data.text() : ev.data;
        if(!running) return;
        let msg; try{ msg = JSON.parse(raw); }catch(e){ return; }
        if(msg.setupComplete){
          orb.className = 'listen'; statusEl.textContent = 'Duplex Live';
          log('DnyanX Duplex: Connected! Speak anytime (turn Camera on for live video).');
          const src = inCtx.createMediaStreamSource(micStream);
          proc = inCtx.createScriptProcessor(4096, 1, 1);
          proc.onaudioprocess = (e)=>{
            if(!ws || ws.readyState !== 1) return;
            if(outCtx && outCtx.currentTime < nextPlay - 0.02) return;
            const pcmF = downsampleTo16k(e.inputBuffer.getChannelData(0), inCtx.sampleRate);
            const buf = new ArrayBuffer(pcmF.length * 2), dv = new DataView(buf);
            for(let i=0;i<pcmF.length;i++){
              const s = Math.max(-1, Math.min(1, pcmF[i]));
              dv.setInt16(i*2, s < 0 ? s * 32768 : s * 32767, true);
            }
            ws.send(JSON.stringify({
              realtimeInput: { mediaChunks: [{ mimeType: 'audio/pcm;rate=16000', data: b64FromBytes(new Uint8Array(buf)) }] }
            }));
          };
          const muteG = inCtx.createGain(); muteG.gain.value = 0; src.connect(proc); proc.connect(muteG); muteG.connect(inCtx.destination);
          camTimer = setInterval(()=>{
            if(!ws || ws.readyState !== 1 || !video || !video.srcObject || !video.videoWidth) return;
            const c = document.createElement('canvas');
            const sc = Math.min(1, 512 / video.videoWidth);
            c.width = Math.round(video.videoWidth * sc); c.height = Math.round(video.videoHeight * sc);
            c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
            const jpg = c.toDataURL('image/jpeg', 0.65).split(',')[1];
            ws.send(JSON.stringify({ realtimeInput: { mediaChunks: [{ mimeType: 'image/jpeg', data: jpg }] } }));
          }, 1200);
        }
        const sc = msg.serverContent;
        if(sc && sc.interrupted){ nextPlay = 0; orb.className = 'listen'; statusEl.textContent = 'Duplex Live'; }
        if(sc && sc.inputTranscription && sc.inputTranscription.text){ window.__dxDupU = (window.__dxDupU || '') + sc.inputTranscription.text; }
        if(sc && sc.outputTranscription && sc.outputTranscription.text){ window.__dxDupA = (window.__dxDupA || '') + sc.outputTranscription.text; }
        const parts = sc && sc.modelTurn && sc.modelTurn.parts ? sc.modelTurn.parts : [];
        for(const p of parts){
          if(p.inlineData && p.inlineData.data) playPcm24k(p.inlineData.data);
          if(p.text){ window.__dxDupA = (window.__dxDupA || '') + p.text; }
        }
        if(sc && sc.turnComplete){
          orb.className = 'listen'; statusEl.textContent = 'Duplex Live';
          const uT = (window.__dxDupU || '').trim(), aT = (window.__dxDupA || '').trim();
          window.__dxDupU = ''; window.__dxDupA = '';
          if(uT || aT){
            if(uT) log('You: ' + uT);
            if(aT) log('DnyanX: ' + aT);
            if(window.__dxSaveLiveTurn) window.__dxSaveLiveTurn(uT || 'Voice call', aT || '(Spoken reply)');
          }
        }
      };
      ws.onerror = ()=>{ log('DnyanX Duplex: Connection error — use Start Talk mode as backup.'); };
      ws.onclose = ()=>{ if(running) stopDuplex(); };
    }catch(e){
      log('DnyanX Duplex: ' + (e.message || 'Could not start') + ' — Start Talk mode is always ready.');
      stopDuplex();
    }
  }

  dBtn.onclick = ()=>{ if(running) stopDuplex(); else startDuplex(); };
  if(endBtn) endBtn.addEventListener('click', stopDuplex);
  if(closeBtn) closeBtn.addEventListener('click', stopDuplex);
})();

window.__dxSaveLiveTurn = function(userText, aiText){
  try{
    const uTxt = '🎙️ ' + (userText || 'Voice message').trim();
    const aTxt = (aiText || '').trim();
    if(!aTxt) return;
    if(typeof chats !== 'undefined' && Array.isArray(chats)){
      let chat = chats.find(x => x.id === activeId);
      if(!chat){
        chat = { id: 'ch_' + Date.now(), title: uTxt.slice(0, 36), messages: [] };
        chats.unshift(chat);
        activeId = chat.id;
      }
      chat.messages.push({ role: 'user', text: uTxt, imgUrl: null, fileLabel: null });
      chat.messages.push({ role: 'model', text: aTxt, imgUrl: null, fileLabel: null, rag: 0 });
      if(typeof saveChats === 'function') saveChats();
      if(typeof renderList === 'function') renderList();
      if(typeof renderMsg === 'function'){
        renderMsg('user', uTxt, null, null, 0, false);
        renderMsg('model', aTxt, null, null, 0, false);
      }
    }else{
      const k = 'dnyanx_chats_v1';
      let arr = JSON.parse(localStorage.getItem(k) || '[]');
      if(!Array.isArray(arr)) arr = [];
      arr.unshift({ id: 'ch_' + Date.now(), title: uTxt.slice(0, 36), messages: [{role:'user',text:uTxt},{role:'model',text:aTxt}] });
      localStorage.setItem(k, JSON.stringify(arr.slice(0, 40)));
    }
  }catch(e){}
};
