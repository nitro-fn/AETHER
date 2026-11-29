const home = document.getElementById('home');
      const status = document.getElementById('status');

      function normalize(value) {
        const v = String(value || '').trim();
        if (!v) return '';
        return /^https?:\/\//i.test(v) ? v : 'https://' + v;
      }

      function open(value) {
        const url = normalize(value);
        if (!url) return;
        chrome.tabs.create({ url });
        status.textContent = 'Opened ' + url;
      }

      chrome.storage.local.get(['aetherHome'], (data) => {
        home.value = data.aetherHome || 'https://github.com';
      });

      home.addEventListener('change', () => {
        chrome.storage.local.set({ aetherHome: normalize(home.value) });
      });

      document.getElementById('openHome').addEventListener('click', () => open(home.value));
      document.getElementById('openPasted').addEventListener('click', async () => {
        try {
          const text = await navigator.clipboard.readText();
          open(text);
        } catch (error) {
          status.textContent = 'Clipboard read blocked. Paste the URL into the field above.';
        }
      });

      document.querySelectorAll('[data-url]').forEach((button) => {
        button.addEventListener('click', () => open(button.dataset.url));
      });
