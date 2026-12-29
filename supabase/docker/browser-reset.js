const generationKey = 'auradesk_demo_generation';
const { generation, pending } = document.body.dataset;
const message = document.querySelector('p');

try {
  if (pending === '0') {
    localStorage.setItem(generationKey, generation);
    location.replace('/');
  } else if (new URLSearchParams(location.search).has('completed')) {
    message.textContent = 'Allow cookies for the local AuraDesk demo, then reload this page.';
  } else {
    const sameGeneration = localStorage.getItem(generationKey) === generation;

    location.replace(sameGeneration ? '/__local_demo_ack' : '/__local_demo_clear');
  }
} catch {
  message.textContent = 'Allow site storage for the local AuraDesk demo, then reload this page.';
}
