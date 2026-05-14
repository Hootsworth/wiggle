document.addEventListener('DOMContentLoaded', () => {
  const providerSelect = document.getElementById('provider');
  const keyInput = document.getElementById('api-key');
  const modelInput = document.getElementById('model-name');
  const shortcutsInput = document.getElementById('shortcuts');
  const keyLabel = document.getElementById('key-label');
  const saveBtn = document.getElementById('save');
  const eyeBtn = document.getElementById('eye');
  const getKeyLink = document.getElementById('get-key-link');
  
  const userMemoryInput = document.getElementById('user-memory');
  const kbTitleInput = document.getElementById('kb-title');
  const kbContentInput = document.getElementById('kb-content');
  const addKbBtn = document.getElementById('add-kb-btn');
  const kbList = document.getElementById('kb-list');

  const links = {
    'gemini': 'https://aistudio.google.com/apikey',
    'openai': 'https://platform.openai.com/api-keys',
    'anthropic': 'https://console.anthropic.com/settings/keys'
  };

  const labels = {
    'gemini': 'GEMINI API KEY',
    'openai': 'OPENAI API KEY',
    'anthropic': 'ANTHROPIC API KEY'
  };

  const defaultModels = {
    'gemini': 'gemini-2.5-flash',
    'openai': 'gpt-5.5-nano',
    'anthropic': 'claude-3-haiku-20240307'
  };

  function renderKb(kbArray) {
    if (!kbList) return;
    kbList.innerHTML = kbArray.map((kb, i) => `
      <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(0,0,0,0.2); padding:4px 8px; border-radius:4px; margin-bottom:4px; font-size:12px;">
        <span>${kb.title}</span>
        <button data-index="${i}" class="del-kb" style="background:none; border:none; color:#fb7185; cursor:pointer;">&times;</button>
      </div>
    `).join('');
    
    document.querySelectorAll('.del-kb').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const index = parseInt(e.target.getAttribute('data-index'));
        chrome.storage.local.get('waKnowledgeBase', (res) => {
          const arr = res.waKnowledgeBase || [];
          arr.splice(index, 1);
          chrome.storage.local.set({ waKnowledgeBase: arr }, () => renderKb(arr));
        });
      });
    });
  }

  // Load state
  chrome.storage.local.get(['activeProvider', 'keys', 'models', 'customShortcuts', 'waUserMemory', 'waKnowledgeBase'], (res) => {
    const provider = res.activeProvider || 'gemini';
    providerSelect.value = provider;
    
    const keys = res.keys || {};
    keyInput.value = keys[provider] || '';

    const models = res.models || {};
    modelInput.value = models[provider] || defaultModels[provider];

    shortcutsInput.value = res.customShortcuts || 'Summarize, Explain, Translate';
    
    updateUI(provider);
  });

  function updateUI(provider) {
    keyLabel.textContent = labels[provider];
    getKeyLink.href = links[provider];
  }

  providerSelect.addEventListener('change', (e) => {
    const provider = e.target.value;
    updateUI(provider);
    
    chrome.storage.local.get(['keys', 'models'], (res) => {
      const keys = res.keys || {};
      keyInput.value = keys[provider] || '';

      const models = res.models || {};
      modelInput.value = models[provider] || defaultModels[provider];
    });
    
    chrome.storage.local.set({ activeProvider: provider });
  });

  // Save on click
  if (addKbBtn) {
    addKbBtn.addEventListener('click', () => {
      const title = kbTitleInput.value.trim();
      const content = kbContentInput.value.trim();
      if (title && content) {
        chrome.storage.local.get('waKnowledgeBase', (res) => {
          const arr = res.waKnowledgeBase || [];
          arr.push({ title, content });
          chrome.storage.local.set({ waKnowledgeBase: arr }, () => {
            kbTitleInput.value = '';
            kbContentInput.value = '';
            renderKb(arr);
          });
        });
      }
    });
  }

  saveBtn.addEventListener('click', () => {
    const provider = providerSelect.value;
    const key = keyInput.value.trim();
    const model = modelInput.value.trim() || defaultModels[provider];
    const shortcuts = shortcutsInput.value.trim() || 'Summarize, Explain, Translate';

    chrome.storage.local.get(['keys', 'models'], (res) => {
      const keys = res.keys || {};
      const models = res.models || {};
      
      keys[provider] = key;
      models[provider] = model;

      chrome.storage.local.set({
        activeProvider: provider,
        keys: keys,
        models: models,
        customShortcuts: shortcuts,
        waUserMemory: userMemoryInput ? userMemoryInput.value.trim() : ''
      }, () => {
        const origHTML = saveBtn.innerHTML;
        saveBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
        saveBtn.style.borderColor = '#10b981';
        setTimeout(() => { 
          saveBtn.innerHTML = origHTML; 
          saveBtn.style.borderColor = '';
        }, 1500);
      });
    });
  });

  // Enter to save
  keyInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') saveBtn.click();
  });

  // Toggle visibility
  eyeBtn.addEventListener('click', () => {
    const isHidden = keyInput.type === 'password';
    keyInput.type = isHidden ? 'text' : 'password';
    eyeBtn.querySelector('span').textContent = isHidden ? 'HIDE' : 'REVEAL';
  });
});
