const clock = document.getElementById('clock');
      const state = document.getElementById('state');
      const status = document.getElementById('status');
      const goal = document.getElementById('goal');
      let data = { running: false, startedAt: 0, accumulated: 0, goalMinutes: 0 };

      function elapsedMs() {
        return data.accumulated + (data.running ? Date.now() - data.startedAt : 0);
      }

      function format(ms) {
        const total = Math.floor(ms / 1000);
        const hours = String(Math.floor(total / 3600)).padStart(2, '0');
        const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
        const seconds = String(total % 60).padStart(2, '0');
        return hours + ':' + minutes + ':' + seconds;
      }

      function paint() {
        clock.textContent = format(elapsedMs());
        state.textContent = data.running ? 'RUNNING' : (data.accumulated ? 'PAUSED' : 'STOPPED');
        if (data.goalMinutes && elapsedMs() >= data.goalMinutes * 60000) {
          status.textContent = 'Goal reached.';
        }
      }

      function persist() {
        chrome.storage.local.set({ aetherGameTimer: data });
      }

      chrome.storage.local.get(['aetherGameTimer'], (result) => {
        data = Object.assign(data, result.aetherGameTimer || {});
        goal.value = data.goalMinutes ? String(data.goalMinutes) : '';
        paint();
      });

      window.setInterval(paint, 1000);

      goal.addEventListener('change', () => {
        data.goalMinutes = Number(goal.value) || 0;
        persist();
        status.textContent = 'Goal saved.';
      });

      document.getElementById('start').addEventListener('click', () => {
        if (!data.running) {
          data.running = true;
          data.startedAt = Date.now();
          status.textContent = '';
          persist();
        }
      });

      document.getElementById('pause').addEventListener('click', () => {
        if (data.running) {
          data.accumulated += Date.now() - data.startedAt;
          data.running = false;
          data.startedAt = 0;
          persist();
        }
      });

      document.getElementById('reset').addEventListener('click', () => {
        data = { running: false, startedAt: 0, accumulated: 0, goalMinutes: data.goalMinutes || 0 };
        persist();
        status.textContent = 'Timer reset.';
        paint();
      });
