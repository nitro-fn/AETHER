const domains = document.getElementById('domains');
      const state = document.getElementById('state');
      const toggle = document.getElementById('toggle');
      const status = document.getElementById('status');

      const defaults = [
        'youtube.com', 'reddit.com', 'tiktok.com', 'twitter.com',
        'x.com', 'facebook.com', 'instagram.com'
      ];

      function paint(enabled) {
        state.textContent = enabled ? 'ON' : 'OFF';
        toggle.textContent = enabled ? 'Disable Guard' : 'Enable Guard';
      }

      chrome.storage.local.get(['focusEnabled', 'focusDomains'], (data) => {
        domains.value = (data.focusDomains || defaults).join('\n');
        paint(Boolean(data.focusEnabled));
      });

      document.getElementById('save').addEventListener('click', () => {
        const list = domains.value.split('\n').map((item) => item.trim()).filter(Boolean);
        chrome.storage.local.set({ focusDomains: list }, () => {
          chrome.runtime.sendMessage({ type: 'focus:update' });
          status.textContent = 'Saved ' + list.length + ' domains.';
        });
      });

      toggle.addEventListener('click', () => {
        const next = state.textContent !== 'ON';
        chrome.storage.local.set({ focusEnabled: next }, () => {
          chrome.runtime.sendMessage({ type: 'focus:update' });
          paint(next);
        });
      });
