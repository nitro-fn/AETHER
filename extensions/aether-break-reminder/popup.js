const state = document.getElementById('state');
      const minutes = document.getElementById('minutes');
      const toggle = document.getElementById('toggle');
      const status = document.getElementById('status');

      function paint(enabled) {
        state.textContent = enabled ? 'ON' : 'OFF';
        toggle.textContent = enabled ? 'Disable Reminder' : 'Enable Reminder';
      }

      chrome.storage.local.get(['breakEnabled', 'breakMinutes'], (data) => {
        minutes.value = String(data.breakMinutes || 45);
        paint(Boolean(data.breakEnabled));
      });

      minutes.addEventListener('change', () => {
        const value = Math.max(1, Number(minutes.value) || 45);
        minutes.value = String(value);
        chrome.storage.local.get(['breakEnabled'], (data) => {
          chrome.storage.local.set({ breakMinutes: value, breakEnabled: Boolean(data.breakEnabled) }, () => {
            chrome.runtime.sendMessage({ type: 'break:update' });
            status.textContent = 'Interval saved.';
          });
        });
      });

      toggle.addEventListener('click', () => {
        const next = state.textContent !== 'ON';
        const value = Math.max(1, Number(minutes.value) || 45);
        chrome.storage.local.set({ breakEnabled: next, breakMinutes: value }, () => {
          chrome.runtime.sendMessage({ type: 'break:update' });
          paint(next);
        });
      });
