const label = document.getElementById('label');
      const value = document.getElementById('value');
      const list = document.getElementById('list');
      const status = document.getElementById('status');

      async function copyText(text) {
        try {
          await navigator.clipboard.writeText(text);
        } catch (error) {
          const temp = document.createElement('textarea');
          temp.value = text;
          document.body.appendChild(temp);
          temp.select();
          document.execCommand('copy');
          temp.remove();
        }
      }

      function render(items) {
        list.innerHTML = '';
        items.forEach((item) => {
          const row = document.createElement('div');
          row.className = 'item';

          const title = document.createElement('div');
          title.className = 'item-title';
          title.textContent = item.label || 'Untitled';

          const preview = document.createElement('pre');
          preview.textContent = item.value.length > 180 ? item.value.slice(0, 180) + '...' : item.value;

          const actions = document.createElement('div');
          actions.className = 'actions';

          const copy = document.createElement('button');
          copy.textContent = 'Copy';
          copy.addEventListener('click', () => copyText(item.value));

          const remove = document.createElement('button');
          remove.className = 'danger';
          remove.textContent = 'Delete';
          remove.addEventListener('click', () => {
            const next = items.filter((entry) => entry.id !== item.id);
            chrome.storage.local.set({ aetherClipboard: next }, () => render(next));
          });

          actions.appendChild(copy);
          actions.appendChild(remove);
          row.appendChild(title);
          row.appendChild(preview);
          row.appendChild(actions);
          list.appendChild(row);
        });
      }

      chrome.storage.local.get(['aetherClipboard'], (data) => render(data.aetherClipboard || []));

      document.getElementById('save').addEventListener('click', () => {
        if (!value.value) return;
        chrome.storage.local.get(['aetherClipboard'], (data) => {
          const items = data.aetherClipboard || [];
          items.push({ id: String(Date.now()), label: label.value.trim(), value: value.value });
          chrome.storage.local.set({ aetherClipboard: items }, () => {
            label.value = '';
            value.value = '';
            render(items);
            status.textContent = 'Saved.';
          });
        });
      });
