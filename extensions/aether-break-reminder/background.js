const ALARM = 'aether-break-alarm';

      async function refresh() {
        const data = await chrome.storage.local.get(['breakEnabled', 'breakMinutes']);
        await chrome.alarms.clear(ALARM);
        if (!data.breakEnabled) return;
        const period = Math.max(1, Number(data.breakMinutes) || 45);
        chrome.alarms.create(ALARM, { periodInMinutes: period });
      }

      chrome.runtime.onInstalled.addListener(refresh);
      chrome.runtime.onStartup.addListener(refresh);
      chrome.runtime.onMessage.addListener((message) => {
        if (message && message.type === 'break:update') refresh();
      });

      chrome.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name !== ALARM) return;
        chrome.notifications.create({
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon48.png'),
          title: 'AETHER // Break',
          message: 'Step away from the screen for a minute.'
        });
      });
