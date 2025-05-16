/**
 * AUTOSAR-SHE MemoryUpdate Web UI Application
 * Client-side cryptographic protocol runner via Pyodide WebAssembly.
 */

// Global state
let pyodideInstance = null;
let isPyodideReady = false;

// DOM Element Selectors
const elements = {
  statusBanner: document.getElementById('status-banner'),
  statusText: document.getElementById('status-text'),
  btnCompute: document.getElementById('btn-compute'),
  btnSample: document.getElementById('btn-sample'),
  btnRandom: document.getElementById('btn-random'),
  btnCopyAll: document.getElementById('btn-copy-all'),
  errorBox: document.getElementById('error-box'),
  toast: document.getElementById('toast'),
  inputs: {
    uid: document.getElementById('uid'),
    authSlot: document.getElementById('auth-slot'),
    kAuth: document.getElementById('k-auth-id'),
    targetSlot: document.getElementById('target-slot'),
    kId: document.getElementById('k-id'),
    cId: document.getElementById('c-id'),
  },
  outputs: {
    m1: document.getElementById('out-m1'),
    m2: document.getElementById('out-m2'),
    m3: document.getElementById('out-m3'),
    m4: document.getElementById('out-m4'),
    m5: document.getElementById('out-m5'),
  },
  randomButtons: {
    uid: document.getElementById('btn-rand-uid'),
    kAuth: document.getElementById('btn-rand-k-auth'),
    kId: document.getElementById('btn-rand-k-id'),
  },
};

// Relative paths to the Python package source files
const PYTHON_SOURCE_FILES = [
  '../autosar_she/__init__.py',
  '../autosar_she/types.py',
  '../autosar_she/algo.py',
  '../autosar_she/protocol.py',
];

// Helper: Show brief floating toast message
function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  setTimeout(() => elements.toast.classList.remove('show'), 2000);
}

// Helper: Update status indicator banner
function setStatus(text, state) {
  elements.statusText.textContent = text;
  elements.statusBanner.className = `status-banner ${state}`;
}

// Helper: Display or clear error banner
function showError(msg) {
  if (msg) {
    elements.errorBox.textContent = msg;
    elements.errorBox.classList.remove('hidden');
  } else {
    elements.errorBox.textContent = '';
    elements.errorBox.classList.add('hidden');
  }
}

/**
 * Dynamically populate slot dropdowns and protection flag checkboxes
 * using metadata directly introspected from Python enums.
 */
function populateSchema(schema) {
  const authSelect = elements.inputs.authSlot;
  const targetSelect = elements.inputs.targetSlot;
  authSelect.innerHTML = '';
  targetSelect.innerHTML = '';

  schema.slots.forEach((slot) => {
    const optAuth = document.createElement('option');
    optAuth.value = slot.name;
    optAuth.textContent = `${slot.name} (${slot.bits})`;
    if (slot.name === 'MASTER_ECU_KEY') optAuth.selected = true;
    authSelect.appendChild(optAuth);

    const optTarget = document.createElement('option');
    optTarget.value = slot.name;
    optTarget.textContent = `${slot.name} (${slot.bits})`;
    if (slot.name === 'KEY_1') optTarget.selected = true;
    targetSelect.appendChild(optTarget);
  });

  const flagsGrid = document.getElementById('flags-grid');
  flagsGrid.innerHTML = '';

  const defaultChecked = ['KEY_USAGE', 'WILDCARD', 'CMAC_USAGE'];

  schema.flags
    .filter((flag) => flag.name !== 'NONE')
    .forEach((flag) => {
    const label = document.createElement('label');
    label.className = 'flag-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.name = 'f_id';
    checkbox.value = flag.name;
    if (defaultChecked.includes(flag.name)) {
      checkbox.checked = true;
    }

    const span = document.createElement('span');
    span.textContent = flag.name;

    label.appendChild(checkbox);
    label.appendChild(span);
    flagsGrid.appendChild(label);
  });
}

// Helper: Clean hex inputs (remove 0x prefix and any whitespace)
function cleanHex(str) {
  if (!str) return '';
  let cleaned = str.trim();
  if (cleaned.startsWith('0x') || cleaned.startsWith('0X')) {
    cleaned = cleaned.substring(2);
  }
  return cleaned.replace(/\s+/g, '').toLowerCase();
}

// Helper: Generate cryptographically secure random hex string
function randomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Initialize Pyodide WebAssembly runtime, load required cryptography
 * wheels, and dynamically fetch autosar_she package sources into memory.
 */
async function initPyodide() {
  if (window.location.protocol === 'file:') {
    setStatus('file:// protocol detected', 'warning');
    showError(
      'Browser security blocks fetching external source files over file:// protocol. ' +
      'Please open via GitHub Pages or a local HTTP server (e.g. "python -m http.server 8000").'
    );
    return;
  }

  try {
    setStatus('Loading Pyodide WebAssembly runtime...', 'loading');
    pyodideInstance = await loadPyodide();

    setStatus('Loading cryptography & bitarray packages...', 'loading');
    await pyodideInstance.loadPackage(['cryptography', 'bitarray']);

    setStatus('Fetching autosar_she package sources...', 'loading');
    pyodideInstance.FS.mkdirTree('/home/pyodide/autosar_she');

    // Fetch each Python source file directly from the repository
    await Promise.all(
      PYTHON_SOURCE_FILES.map(async (filePath) => {
        const response = await fetch(filePath);
        if (!response.ok) {
          throw new Error(`Failed to fetch ${filePath} (${response.status} ${response.statusText})`);
        }
        const filename = filePath.split('/').pop();
        const sourceText = await response.text();
        pyodideInstance.FS.writeFile(`/home/pyodide/autosar_she/${filename}`, sourceText);
      })
    );

    // Register protocol wrapper and schema reflection in Python
    await pyodideInstance.runPythonAsync(`
import json
from functools import reduce
import operator
from autosar_she import MemorySlot, ProtectionFlag, memory_update

def get_schema():
    slots = [{"name": s.name, "bits": s.value.to01()} for s in MemorySlot]
    flags = [
        {"name": name, "value": member.value}
        for name, member in ProtectionFlag.__members__.items()
        if name != "NONE"
    ]
    return json.dumps({"slots": slots, "flags": flags})

def run_memory_update(uid_hex, auth_id_str, k_auth_id_hex, id_str, k_id_hex, c_id_int, flag_names_json):
    uid = bytes.fromhex(uid_hex)
    auth_id = MemorySlot[auth_id_str]
    k_auth_id = bytes.fromhex(k_auth_id_hex)
    id_ = MemorySlot[id_str]
    k_id = bytes.fromhex(k_id_hex)
    c_id = int(c_id_int)
    
    # Resolve flags dynamically from the library's ProtectionFlag enum
    flag_names = json.loads(flag_names_json)
    f_id = reduce(
        operator.or_,
        [ProtectionFlag[name] for name in flag_names],
        ProtectionFlag.NONE,
    )
    
    m1, m2, m3, m4, m5 = memory_update(
        uid=uid,
        auth_id=auth_id,
        k_auth_id=k_auth_id,
        id_=id_,
        k_id=k_id,
        c_id=c_id,
        f_id=f_id,
    )
    return json.dumps({
        "m1": m1.hex(),
        "m2": m2.hex(),
        "m3": m3.hex(),
        "m4": m4.hex(),
        "m5": m5.hex(),
    })
`);

    // Introspect slots and flags from Python and populate DOM
    const getSchema = pyodideInstance.globals.get('get_schema');
    const schema = JSON.parse(getSchema());
    populateSchema(schema);

    isPyodideReady = true;
    setStatus('Ready', 'ready');
    elements.btnCompute.disabled = false;

    // Run initial computation with default values
    computeProtocol();
  } catch (err) {
    console.error('Initialization failed:', err);
    setStatus('Failed to load Python runtime', 'error');
    showError('Initialization error: ' + err.message);
  }
}

/**
 * Validate inputs and execute the MemoryUpdate protocol calculation.
 */
function computeProtocol() {
  showError('');
  if (!isPyodideReady) {
    showError('Python WebAssembly environment is still loading. Please wait.');
    return;
  }

  const uid = cleanHex(elements.inputs.uid.value);
  const kAuth = cleanHex(elements.inputs.kAuth.value);
  const kId = cleanHex(elements.inputs.kId.value);
  const authSlot = elements.inputs.authSlot.value;
  const targetSlot = elements.inputs.targetSlot.value;
  const rawCId = elements.inputs.cId.value;

  // Validation: Hex characters & byte lengths
  const hexRegex = /^[0-9a-fA-F]*$/;
  if (!hexRegex.test(uid) || uid.length !== 30) {
    showError(`Invalid UID: Expected 15 bytes (30 hex chars), got ${uid.length / 2} bytes.`);
    return;
  }
  if (!hexRegex.test(kAuth) || kAuth.length !== 32) {
    showError(`Invalid Authorizing Key (k_auth_id): Expected 16 bytes (32 hex chars), got ${kAuth.length / 2} bytes.`);
    return;
  }
  if (!hexRegex.test(kId) || kId.length !== 32) {
    showError(`Invalid Target Key (k_id): Expected 16 bytes (32 hex chars), got ${kId.length / 2} bytes.`);
    return;
  }

  // Validation: 28-bit unsigned counter
  const cId = parseInt(rawCId, 10);
  if (isNaN(cId) || cId < 0 || cId > 268435455) {
    showError('Invalid Counter (c_id): Must be an integer between 0 and 268,435,455 (28-bit unsigned integer).');
    return;
  }

  // Collect checked flag names directly from UI
  const checkedFlags = Array.from(document.querySelectorAll('input[name="f_id"]:checked'))
    .map((cb) => cb.value)
    .filter((name) => name !== 'NONE');

  try {
    elements.btnCompute.disabled = true;
    const pyFunc = pyodideInstance.globals.get('run_memory_update');
    const jsonResult = pyFunc(
      uid,
      authSlot,
      kAuth,
      targetSlot,
      kId,
      cId,
      JSON.stringify(checkedFlags)
    );
    const res = JSON.parse(jsonResult);

    elements.outputs.m1.value = res.m1;
    elements.outputs.m2.value = res.m2;
    elements.outputs.m3.value = res.m3;
    elements.outputs.m4.value = res.m4;
    elements.outputs.m5.value = res.m5;
  } catch (err) {
    console.error('Computation error:', err);
    showError('Protocol execution error: ' + err.message);
  } finally {
    elements.btnCompute.disabled = false;
  }
}

/**
 * Register DOM event handlers
 */
function setupEventListeners() {
  // Compute button
  elements.btnCompute.addEventListener('click', computeProtocol);

  // Random buttons for individual inputs
  elements.randomButtons.uid.addEventListener('click', () => {
    elements.inputs.uid.value = randomHex(15);
    if (isPyodideReady) computeProtocol();
  });

  elements.randomButtons.kAuth.addEventListener('click', () => {
    elements.inputs.kAuth.value = randomHex(16);
    if (isPyodideReady) computeProtocol();
  });

  elements.randomButtons.kId.addEventListener('click', () => {
    elements.inputs.kId.value = randomHex(16);
    if (isPyodideReady) computeProtocol();
  });

  // Randomize all inputs
  elements.btnRandom.addEventListener('click', () => {
    elements.inputs.uid.value = randomHex(15);
    elements.inputs.kAuth.value = randomHex(16);
    elements.inputs.kId.value = randomHex(16);
    if (isPyodideReady) computeProtocol();
  });

  // Load sample test vector from README
  elements.btnSample.addEventListener('click', () => {
    elements.inputs.uid.value = '0102030405060708090a0b0c0d0e0f';
    elements.inputs.authSlot.value = 'MASTER_ECU_KEY';
    elements.inputs.kAuth.value = '345a196cf7dd91b99773d5f183661c7b';
    elements.inputs.targetSlot.value = 'KEY_1';
    elements.inputs.kId.value = '28c77534040eb793a8d86cdd82f1692c';
    elements.inputs.cId.value = '3';

    const sampleFlags = ['WILDCARD', 'KEY_USAGE', 'CMAC_USAGE'];
    document.querySelectorAll('input[name="f_id"]').forEach((cb) => {
      cb.checked = sampleFlags.includes(cb.value);
    });

    if (isPyodideReady) computeProtocol();
  });

  // Copy individual output fields
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-copy');
      const inputEl = document.getElementById(targetId);
      if (inputEl && inputEl.value) {
        navigator.clipboard
          .writeText(inputEl.value)
          .then(() => {
            showToast(`Copied ${targetId.replace('out-', '').toUpperCase()} to clipboard!`);
          })
          .catch((err) => console.error('Copy failed:', err));
      }
    });
  });

  // Copy all outputs as JSON
  elements.btnCopyAll.addEventListener('click', () => {
    const allResults = {
      m1: elements.outputs.m1.value,
      m2: elements.outputs.m2.value,
      m3: elements.outputs.m3.value,
      m4: elements.outputs.m4.value,
      m5: elements.outputs.m5.value,
    };
    if (allResults.m1) {
      navigator.clipboard
        .writeText(JSON.stringify(allResults, null, 2))
        .then(() => showToast('Copied M1–M5 results JSON to clipboard!'));
    }
  });
}

// Bootstrap on DOM ready
window.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  initPyodide();
});
