const commands = [
        ['Status', 'git status --short'],
        ['Switch branch', 'git switch -c feature/name'],
        ['List branches', 'git branch -a'],
        ['Stage all', 'git add -A'],
        ['Commit', 'git commit -m "message"'],
        ['Pull rebase', 'git pull --rebase'],
        ['Push', 'git push -u origin HEAD'],
        ['Stash', 'git stash push -m "wip"'],
        ['Stash pop', 'git stash pop'],
        ['Undo last commit', 'git reset --soft HEAD~1'],
        ['Discard file', 'git restore --source=HEAD -- path/to/file'],
        ['Amend commit', 'git commit --amend --no-edit'],
        ['Interactive rebase', 'git rebase -i HEAD~5'],
        ['Show log', 'git log --oneline --graph --decorate -20'],
        ['Prune remotes', 'git fetch --prune'],
        ['Find commit', 'git log -S"text" --oneline'],
        ['Clean untracked', 'git clean -fd'],
        ['Clone shallow', 'git clone --depth=1 URL']
      ];

      const filter = document.getElementById('filter');
      const list = document.getElementById('list');
      const status = document.getElementById('status');

      function render() {
        const term = filter.value.toLowerCase();
        list.innerHTML = '';
        commands.filter((entry) => (entry[0] + ' ' + entry[1]).toLowerCase().includes(term)).forEach((entry) => {
          const name = entry[0];
          const command = entry[1];

          const row = document.createElement('div');
          row.className = 'item';

          const title = document.createElement('div');
          title.className = 'item-title';
          title.textContent = name;

          const pre = document.createElement('pre');
          pre.textContent = command;

          const copy = document.createElement('button');
          copy.textContent = 'Copy';
          copy.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(command);
              status.textContent = 'Copied ' + name;
            } catch (error) {
              status.textContent = 'Copy blocked by browser.';
            }
          });

          row.appendChild(title);
          row.appendChild(pre);
          row.appendChild(copy);
          list.appendChild(row);
        });
      }

      filter.addEventListener('input', render);
      render();
