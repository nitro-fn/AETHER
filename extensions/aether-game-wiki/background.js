const GENERAL = 'aetherWikiGeneral';
      const FANDOM = 'aetherWikiFandom';

      function installMenus() {
        chrome.contextMenus.removeAll(() => {
          chrome.contextMenus.create({
            id: GENERAL,
            title: "Search wiki for '%s'",
            contexts: ['selection']
          });
          chrome.contextMenus.create({
            id: FANDOM,
            title: "Search Fandom for '%s'",
            contexts: ['selection']
          });
        });
      }

      chrome.runtime.onInstalled.addListener(installMenus);
      chrome.runtime.onStartup.addListener(installMenus);

      chrome.contextMenus.onClicked.addListener((info) => {
        const query = String(info.selectionText || '').trim();
        if (!query) return;

        const target = info.menuItemId === FANDOM
          ? 'https://www.google.com/search?q=' + encodeURIComponent(query + ' site:fandom.com')
          : 'https://www.google.com/search?q=' + encodeURIComponent(query + ' wiki');

        chrome.tabs.create({ url: target });
      });
