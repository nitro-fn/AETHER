document.querySelectorAll('[data-url]').forEach((button) => {
        button.addEventListener('click', () => chrome.tabs.create({ url: button.dataset.url }));
      });
