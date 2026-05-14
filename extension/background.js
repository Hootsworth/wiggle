/**
 * Wiggle — Background Service Worker
 * Handles Context Menus & LLM API Proxy
 */

// Context menu for quick AI actions
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'wiggle-ask',
    title: 'Ask Wiggle about "%s"',
    contexts: ['selection'],
  });

  chrome.contextMenus.create({
    id: 'wiggle-summarize',
    title: 'Summarize with Wiggle',
    contexts: ['selection'],
  });

  chrome.contextMenus.create({
    id: 'wiggle-explain',
    title: 'Explain with Wiggle',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;

  const actionMap = {
    'wiggle-ask': 'ask',
    'wiggle-summarize': 'summarize',
    'wiggle-explain': 'explain',
  };

  const action = actionMap[info.menuItemId];
  if (action && info.selectionText) {
    chrome.tabs.sendMessage(tab.id, {
      type: 'wiggle-context-action',
      action,
      text: info.selectionText,
    });
  }
});

// --- Semantic Browser History Indexing ---
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && !tab.url.startsWith('chrome')) {
    chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: () => {
        try {
          // Extract plain text for semantic search
          return document.body.innerText.replace(/\s+/g, ' ').substring(0, 1000);
        } catch(e) { return ''; }
      }
    }).then((results) => {
      if (results && results[0] && results[0].result) {
        chrome.storage.local.get(['waSemanticHistory'], (res) => {
          const hist = res.waSemanticHistory || [];
          if (hist.length > 0 && hist[hist.length-1].url === tab.url) return; // Dedupe
          hist.push({ url: tab.url, title: tab.title, text: results[0].result, time: Date.now() });
          if (hist.length > 50) hist.shift(); // Keep last 50 pages locally
          chrome.storage.local.set({ waSemanticHistory: hist });
        });
      }
    }).catch(e => {}); // Ignore scripting errors on restricted pages
  }
});

// --- API Proxy for CORS / CSP bypass ---
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'capture-screenshot') {
    chrome.tabs.captureVisibleTab(null, {format: 'jpeg', quality: 40}, (dataUrl) => {
      sendResponse({ dataUrl });
    });
    return true;
  }

  if (request.type === 'get-tabs') {
    chrome.tabs.query({ windowType: 'normal' }, (tabs) => {
      sendResponse({ tabs: tabs.map(t => ({ id: t.id, title: t.title, url: t.url })) });
    });
    return true;
  }

  if (request.type === 'swarm-research') {
    (async () => {
       try {
         const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(request.query)}`;
         const res = await fetch(url);
         const text = await res.text();
         
         // Extract text snippets from DuckDuckGo HTML
         const snippetMatches = [...text.matchAll(/class="result__snippet[^>]*>(.*?)<\/a>/gi)].slice(0, 5);
         let combinedInfo = snippetMatches.map(m => m[1].replace(/<[^>]*>?/gm, '').trim()).join('\n\n');
         
         if (!combinedInfo) combinedInfo = "No search results found.";
         sendResponse({ success: true, data: combinedInfo });
       } catch(e) {
         sendResponse({ success: false, error: e.message });
       }
    })();
    return true;
  }

  if (request.type === 'get-tab-content') {
    chrome.scripting.executeScript({
      target: { tabId: request.tabId },
      func: () => {
        const clone = document.body.cloneNode(true);
        // Strip heavy non-text elements to save tokens
        clone.querySelectorAll('script, style, nav, footer, iframe, img, svg').forEach(e => e.remove());
        // Clean whitespace and limit to ~4000 characters
        return clone.innerText.replace(/\s+/g, ' ').trim().substring(0, 4000);
      }
    }).then(results => {
      sendResponse({ content: results[0]?.result || 'No text content found.' });
    }).catch(err => {
      sendResponse({ content: 'Could not read tab context (blocked by browser or internal page).' });
    });
    return true;
  }

  if (request.type === 'llm-request') {
    (async () => {
      try {
        let imageDataUrl = request.image;
        
        // If it's a raw URL (CORS tainted canvas fallback), fetch it in the background
        if (imageDataUrl && imageDataUrl.startsWith('http')) {
          const imgRes = await fetch(imageDataUrl);
          const blob = await imgRes.blob();
          imageDataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(blob);
          });
        }
        
        const result = await handleLLMRequest(request.prompt, imageDataUrl);
        sendResponse({ success: true, text: result });
      } catch (error) {
        sendResponse({ success: false, error: error.message });
      }
    })();
    
    return true; // Keep message channel open for async response
  }
});

async function handleLLMRequest(prompt, imageDataUrl) {
  const res = await chrome.storage.local.get(['activeProvider', 'keys', 'models']);
  const provider = res.activeProvider || 'gemini';
  const keys = res.keys || {};
  const models = res.models || {};
  const apiKey = keys[provider];
  
  const defaultModels = {
    'gemini': 'gemini-2.5-flash',
    'openai': 'gpt-5.5-nano',
    'anthropic': 'claude-3-haiku-20240307'
  };
  const modelId = models[provider] || defaultModels[provider];

  if (!apiKey) {
    throw new Error(`API key for ${provider} is missing. Please set it in the Wiggle extension settings.`);
  }

  if (provider === 'gemini') {
    return await askGemini(apiKey, prompt, imageDataUrl, modelId);
  } else if (provider === 'openai') {
    return await askOpenAI(apiKey, prompt, imageDataUrl, modelId);
  } else if (provider === 'anthropic') {
    return await askAnthropic(apiKey, prompt, imageDataUrl, modelId);
  }
}

async function askGemini(key, prompt, image, modelId) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${key}`;
  
  const parts = [{ text: prompt }];
  
  if (image) {
    // image is assumed to be a data URL: "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
    const match = image.match(/^data:(image\/[a-z]+);base64,(.*)$/);
    if (match) {
      parts.push({
        inline_data: {
          mime_type: match[1],
          data: match[2]
        }
      });
    }
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: parts }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 1024 }
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(()=>({}));
    throw new Error(err.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response.';
}

async function askOpenAI(key, prompt, image, modelId) {
  const url = 'https://api.openai.com/v1/chat/completions';
  
  const content = [{ type: 'text', text: prompt }];
  
  if (image) {
    content.push({
      type: 'image_url',
      image_url: { url: image }
    });
  }

  const isReasoningModel = modelId.startsWith('o1') || modelId.startsWith('o3') || modelId.includes('nano');
  
  const requestBody = {
    model: modelId,
    messages: [{ role: 'user', content: content }]
  };

  if (isReasoningModel) {
    requestBody.max_completion_tokens = 1024;
  } else {
    requestBody.max_tokens = 1024;
    requestBody.temperature = 0.7;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${key}`
    },
    body: JSON.stringify(requestBody)
  });

  if (!response.ok) {
    const err = await response.json().catch(()=>({}));
    throw new Error(err.error?.message || `OpenAI API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || 'No response.';
}

async function askAnthropic(key, prompt, image, modelId) {
  const url = 'https://api.anthropic.com/v1/messages';
  
  const content = [];
  
  if (image) {
    const match = image.match(/^data:(image\/[a-z]+);base64,(.*)$/);
    if (match) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: match[1],
          data: match[2]
        }
      });
    }
  }
  
  content.push({ type: 'text', text: prompt });

  const response = await fetch(url, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true' // In case it's strict
    },
    body: JSON.stringify({
      model: modelId,
      messages: [{ role: 'user', content: content }],
      max_tokens: 1024,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(()=>({}));
    throw new Error(err.error?.message || `Anthropic API error: ${response.status}`);
  }

  const data = await response.json();
  return data.content?.[0]?.text || 'No response.';
}
