const note = document.getElementById('note');
      const status = document.getElementById('status');
      let timer = null;

      chrome.storage.local.get(['aetherMeetingNote'], (data) => {
        note.value = data.aetherMeetingNote || '';
      });

      note.addEventListener('input', () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          chrome.storage.local.set({ aetherMeetingNote: note.value });
          status.textContent = 'Saved locally.';
        }, 250);
      });

      document.getElementById('clear').addEventListener('click', () => {
        note.value = '';
        chrome.storage.local.set({ aetherMeetingNote: '' });
        status.textContent = 'Cleared.';
      });

      document.getElementById('export').addEventListener('click', () => {
        const blob = new Blob([note.value], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const stamp = new Date().toISOString().slice(0, 10);
        chrome.downloads.download({ url, filename: 'aether-notes-' + stamp + '.md', saveAs: true }, () => {
          URL.revokeObjectURL(url);
          status.textContent = 'Markdown export started.';
        });
      });
