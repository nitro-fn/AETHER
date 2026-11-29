const pattern = document.getElementById('pattern');
      const flags = document.getElementById('flags');
      const text = document.getElementById('text');
      const output = document.getElementById('output');
      const status = document.getElementById('status');

      function escapeHtml(value) {
        return value.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
      }

      function run() {
        if (!pattern.value) {
          output.textContent = '';
          status.textContent = 'Enter a pattern.';
          return;
        }

        try {
          const expression = new RegExp(pattern.value, flags.value);
          const source = text.value;
          const matches = source.match(expression) || [];
          const highlightFlags = expression.flags.includes('g') ? expression.flags : expression.flags + 'g';
          const highlighter = new RegExp(expression.source, highlightFlags);
          const highlighted = escapeHtml(source).replace(highlighter, (match) => {
            return '<mark>' + escapeHtml(match) + '</mark>';
          });
          output.innerHTML = highlighted || '&nbsp;';
          status.textContent = matches.length + ' match(es)';
        } catch (error) {
          output.textContent = '';
          status.textContent = 'Invalid pattern: ' + error.message;
        }
      }

      document.getElementById('run').addEventListener('click', run);
      document.addEventListener('keydown', (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') run();
      });
