const generationKey = 'auradesk_demo_generation';
const { generation, pending } = document.body.dataset;
const message = document.querySelector('p');

async function openLocalDemo() {
  try {
    if (pending === '0') {
      localStorage.setItem(generationKey, generation);
      location.replace('/');

      return;
    }

    if (new URLSearchParams(location.search).has('completed')) {
      message.textContent = 'Allow cookies for the local AuraDesk demo, then reload this page.';

      return;
    }

    if (localStorage.getItem(generationKey) !== generation) {
      const response = await fetch('/__local_demo_clear', {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });

      if (response.status !== 204) throw new Error('Demo reset request failed.');
      localStorage.setItem(generationKey, generation);
    }

    location.replace('/__local_demo_ack');
  } catch {
    message.textContent = 'The local demo session could not be reset. Allow site storage and reload to try again.';
  }
}

void openLocalDemo();
