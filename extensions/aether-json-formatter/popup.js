const input = document.getElementById('input');
      const output = document.getElementById('output');
      const status = document.getElementById('status');

      function parse() {
        try {
          return JSON.parse(input.value);
        } catch (error) {
          status.textContent = 'Invalid JSON: ' + error.message;
          return null;
        }
      }

      document.getElementById('format').addEventListener('click', () => {
        const value = parse();
        if (value === null) return;
        output.textContent = JSON.stringify(value, null, 2);
        status.textContent = 'Formatted.';
      });

      document.getElementById('minify').addEventListener('click', () => {
        const value = parse();
        if (value === null) return;
        output.textContent = JSON.stringify(value);
        status.textContent = 'Minified.';
      });

      document.getElementById('copy').addEventListener('click', async () => {
        if (!output.textContent) return;
        try {
          await navigator.clipboard.writeText(output.textContent);
          status.textContent = 'Copied.';
        } catch (error) {
          status.textContent = 'Copy blocked by browser.';
        }
      });
