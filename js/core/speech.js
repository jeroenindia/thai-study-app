/*
 * Speech — text-to-speech (read aloud) and speech recognition (pronunciation practice).
 *
 * Uses the browser's Web Speech API. On macOS the Thai system voice is "Kanya";
 * more Thai voices can be downloaded in System Settings → Accessibility → Spoken Content.
 * Long texts are spoken in chunks because some browsers stop long utterances early.
 */
(function () {
  'use strict';

  const synth = window.speechSynthesis || null;
  let voices = [];
  let queueToken = 0;   // increments on stop() so stale queues end
  let speaking = false;

  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices();
  }
  if (synth) {
    loadVoices();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', loadVoices);
    else synth.onvoiceschanged = loadVoices;
  }

  const Speech = {
    supported: !!synth,

    /** Voices for a language prefix, e.g. 'th' or 'en'. */
    voicesFor(lang) {
      return voices.filter(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith(lang));
    },

    /** The voice to use for a language, honouring the user's choice in settings. */
    pickVoice(lang) {
      const settings = Store.get('settings', {});
      const wanted = lang === 'th' ? settings.thaiVoice : settings.englishVoice;
      const list = this.voicesFor(lang);
      return list.find(v => v.voiceURI === wanted) || list.find(v => v.localService) || list[0] || null;
    },

    get isSpeaking() { return speaking; },

    stop() {
      queueToken++;
      speaking = false;
      if (synth) synth.cancel();
      document.dispatchEvent(new CustomEvent('speech:stop'));
    },

    /**
     * Speak one piece of text. Resolves when finished (or stopped).
     * @param {string} text
     * @param {{lang?:string, rate?:number, pitch?:number, voice?:SpeechSynthesisVoice}} opts
     */
    speakOnce(text, opts = {}) {
      return new Promise(resolve => {
        if (!synth || !text) return resolve(false);
        const settings = Store.get('settings', {});
        const lang = opts.lang || (Thai.hasThai(text) ? 'th' : 'en');
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === 'th' ? 'th-TH' : 'en-GB';
        const voice = opts.voice || this.pickVoice(lang);
        if (voice) u.voice = voice;
        u.rate = opts.rate || settings.rate || 0.9;
        u.pitch = opts.pitch || 1;
        u.onend = () => resolve(true);
        u.onerror = () => resolve(false);
        synth.speak(u);
      });
    },

    /**
     * Speak a list of chunks one after another.
     * onChunk(index) is called as each chunk starts (for highlighting).
     */
    async speakQueue(chunks, opts = {}) {
      this.stop();
      const token = queueToken;
      speaking = true;
      document.dispatchEvent(new CustomEvent('speech:start'));
      for (let i = 0; i < chunks.length; i++) {
        if (token !== queueToken) return false;
        const chunk = typeof chunks[i] === 'string' ? { text: chunks[i] } : chunks[i];
        if (opts.onChunk) opts.onChunk(i, chunk);
        if (chunk.waitMs) await new Promise(r => setTimeout(r, chunk.waitMs)); // learner's turn: silence
        else await this.speakOnce(chunk.text, Object.assign({}, opts, chunk.opts || {}));
        if (opts.pauseMs && token === queueToken) await new Promise(r => setTimeout(r, opts.pauseMs));
      }
      if (token === queueToken) {
        speaking = false;
        document.dispatchEvent(new CustomEvent('speech:stop'));
        if (opts.onDone) opts.onDone();
      }
      return true;
    },

    /** Speak a (possibly long) text, split into sentence-sized chunks. */
    speak(text, opts = {}) {
      const chunks = Thai.hasThai(text) ? Thai.splitSentences(text, 60) : [text];
      return this.speakQueue(chunks, opts);
    },

    // ---------- Speech recognition (pronunciation practice) ----------

    get recognitionSupported() {
      return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    },

    /** Listen once and resolve with the recognised text (Thai by default). */
    listen(lang = 'th-TH') {
      return new Promise((resolve, reject) => {
        const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Rec) return reject(new Error('Speech recognition is not supported in this browser. Try Chrome or Safari.'));
        const rec = new Rec();
        rec.lang = lang;
        rec.interimResults = false;
        rec.maxAlternatives = 3;
        rec.onresult = e => {
          const alts = Array.from(e.results[0]).map(r => r.transcript);
          resolve({ text: alts[0] || '', alternatives: alts });
        };
        rec.onerror = e => reject(new Error(e.error === 'not-allowed' ? 'Microphone access was refused.' : 'Could not recognise speech (' + e.error + ').'));
        rec.onnomatch = () => resolve({ text: '', alternatives: [] });
        rec.start();
      });
    }
  };

  window.Speech = Speech;
})();
