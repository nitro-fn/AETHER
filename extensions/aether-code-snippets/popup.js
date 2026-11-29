const language = document.getElementById('language');
      const title = document.getElementById('title');
      const code = document.getElementById('code');
      const filter = document.getElementById('filter');
      const list = document.getElementById('list');
      const status = document.getElementById('status');
      let all = [];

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

      function render() {
        const term = filter.value.toLowerCase();
        const shown = all.filter((snippet) => {
          return (snippet.language + ' ' + snippet.title + ' ' + snippet.code).toLowerCase().includes(term);
        });

        list.innerHTML = '';
        shown.forEach((snippet) => {
          const row = document.createElement('div');
          row.className = 'item';

          const heading = document.createElement('div');
          heading.className = 'item-title';
          heading.textContent = snippet.language + ' · ' + snippet.title;

          const pre = document.createElement('pre');
          pre.textContent = snippet.code;

          const actions = document.createElement('div');
          actions.className = 'actions';

          const copy = document.createElement('button');
          copy.textContent = 'Copy';
          copy.addEventListener('click', () => copyText(snippet.code));

          const remove = document.createElement('button');
          remove.className = 'danger';
          remove.textContent = 'Delete';
          remove.addEventListener('click', () => {
            all = all.filter((entry) => entry.id !== snippet.id);
            chrome.storage.local.set({ aetherSnippets: all }, render);
          });

          actions.appendChild(copy);
          actions.appendChild(remove);
          row.appendChild(heading);
          row.appendChild(pre);
          row.appendChild(actions);
          list.appendChild(row);
        });
      }

      chrome.storage.local.get(['aetherSnippets'], (data) => {
        all = data.aetherSnippets || [];
        render();
      });

      filter.addEventListener('input', render);

      document.getElementById('save').addEventListener('click', () => {
        if (!code.value) return;
        all.push({
          id: String(Date.now()),
          language: language.value.trim() || 'text',
          title: title.value.trim() || 'Untitled',
          code: code.value
        });
        chrome.storage.local.set({ aetherSnippets: all }, () => {
          language.value = '';
          title.value = '';
          code.value = '';
          render();
          status.textContent = 'Snippet saved.';
        });
      });
