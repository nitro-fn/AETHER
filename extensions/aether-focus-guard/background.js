const MAX_RULES = 1000;
      const RESOURCE_TYPES = [
        'main_frame', 'sub_frame', 'stylesheet', 'script', 'image',
        'font', 'object', 'xmlhttprequest', 'ping', 'media', 'websocket'
      ];

      function clean(domain) {
        return String(domain || '')
          .trim()
          .replace(/^https?:\/\//i, '')
          .replace(/^www\./i, '')
          .split('/')[0];
      }

      function buildRules(list) {
        return list.slice(0, MAX_RULES).map((raw, index) => ({
          id: index + 1,
          priority: 1,
          action: { type: 'block' },
          condition: {
            urlFilter: '||' + clean(raw) + '^',
            resourceTypes: RESOURCE_TYPES
          }
        })).filter((rule) => rule.condition.urlFilter.length > 3);
      }

      async function refresh() {
        const data = await chrome.storage.local.get(['focusEnabled', 'focusDomains']);
        const rules = data.focusEnabled ? buildRules(data.focusDomains || []) : [];
        const removeRuleIds = Array.from({ length: MAX_RULES }, (_, index) => index + 1);
        await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: rules });
      }

      chrome.runtime.onInstalled.addListener(refresh);
      chrome.runtime.onStartup.addListener(refresh);
      chrome.runtime.onMessage.addListener((message) => {
        if (message && message.type === 'focus:update') refresh();
      });
