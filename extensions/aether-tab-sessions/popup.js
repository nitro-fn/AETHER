const list = document.getElementById('list');
      const status = document.getElementById('status');

      function render(sessions) {
        list.innerHTML = '';
        if (!sessions.length) {
          list.innerHTML = '<div class="item"><div class="item-title">No sessions yet</div><div class="item-meta">Save your current tabs to start.</div></div>';
          return;
        }

        sessions.slice().reverse().forEach((session) => {
          const item = document.createElement('div');
          item.className = 'item';

          const title = document.createElement('div');
          title.className = 'item-title';
          title.textContent = new Date(session.createdAt).toLocaleString();

          const meta = document.createElement('div');
          meta.className = 'item-meta';
          meta.textContent = session.tabs.length + ' tabs';

          const actions = document.createElement('div');
          actions.className = 'actions';

          const restore = document.createElement('button');
          restore.textContent = 'Restore';
          restore.addEventListener('click', () => {
            session.tabs.forEach((tab) => chrome.tabs.create({ url: tab.url }));
            status.textContent = 'Restored ' + session.tabs.length + ' tabs.';
          });

          const remove = document.createElement('button');
          remove.className = 'danger';
          remove.textContent = 'Delete';
          remove.addEventListener('click', () => {
            const next = sessions.filter((entry) => entry.id !== session.id);
            chrome.storage.local.set({ aetherSessions: next }, () => render(next));
          });

          actions.appendChild(restore);
          actions.appendChild(remove);
          item.appendChild(title);
          item.appendChild(meta);
          item.appendChild(actions);
          list.appendChild(item);
        });
      }

      chrome.storage.local.get(['aetherSessions'], (data) => render(data.aetherSessions || []));

      document.getElementById('save').addEventListener('click', () => {
        chrome.tabs.query({}, (tabs) => {
          const clean = tabs
            .filter((tab) => tab.url && !tab.url.startsWith('chrome://'))
            .map((tab) => ({ title: tab.title, url: tab.url }));

          const session = { id: String(Date.now()), createdAt: Date.now(), tabs: clean };
          chrome.storage.local.get(['aetherSessions'], (data) => {
            const sessions = data.aetherSessions || [];
            sessions.push(session);
            chrome.storage.local.set({ aetherSessions: sessions }, () => {
              render(sessions);
              status.textContent = 'Saved ' + clean.length + ' tabs.';
            });
          });
        });
      });
