(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __esm = (fn, res) => function __init() {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  };
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key2 of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key2) && key2 !== except)
          __defProp(to, key2, { get: () => from[key2], enumerable: !(desc = __getOwnPropDesc(from, key2)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // ui/dialogs.js
  function dialogSnapshot(dialog2) {
    const form = [...dialog2.querySelectorAll("form")].find(
      (f) => guardedForms.has(f.id)
    );
    if (!form) return null;
    const fields = [...form.querySelectorAll("input,select,textarea")].filter((e) => e.id !== "theme-mode" && !e.disabled).map((e) => [
      e.id,
      e.type === "checkbox" || e.type === "radio" ? e.checked : e.type === "file" ? [...e.files].map((f) => f.name).join(";") : e.value
    ]);
    return JSON.stringify([fields, dialog2.unsavedState?.()]);
  }
  function openDialog(dialog2) {
    if (dialog2.open) return;
    baselines.set(dialog2, dialogSnapshot(dialog2));
    dialog2.showModal();
  }
  function outsideDialog(dialog2, event) {
    const box = dialog2.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  }
  function requestDialogClose(dialog2) {
    if (!dialog2?.open) return;
    const baseline = baselines.get(dialog2);
    if (baseline == null || baseline === dialogSnapshot(dialog2)) {
      dialog2.close();
      return;
    }
    if (document.getElementById("unsaved-dialog")?.open) return;
    const prompt = document.createElement("dialog");
    prompt.id = "unsaved-dialog";
    prompt.innerHTML = '<h2>Save changes?</h2><p>You have unsaved changes.</p><div class="group-controls"><button type="button" data-choice="save" class="primary">Save</button><button type="button" data-choice="discard">Discard</button><button type="button" data-choice="keep">Keep editing</button></div>';
    prompt.addEventListener("close", () => prompt.remove(), { once: true });
    prompt.onclick = (event) => {
      const choice = event.target.closest("[data-choice]")?.dataset.choice;
      if (!choice) return;
      prompt.close();
      if (choice === "discard") dialog2.close();
      else if (choice === "save") {
        const form = [...dialog2.querySelectorAll("form")].find(
          (f) => guardedForms.has(f.id)
        );
        form?.requestSubmit();
      }
    };
    document.body.append(prompt);
    prompt.showModal();
  }
  function initDialogs() {
    let down = null;
    document.addEventListener(
      "pointerdown",
      (event) => {
        const dialog2 = event.target.closest("dialog[open]");
        down = dialog2 && event.target === dialog2 && outsideDialog(dialog2, event) ? dialog2 : null;
      },
      true
    );
    document.addEventListener(
      "pointerup",
      (event) => {
        if (down && event.target === down && outsideDialog(down, event))
          requestDialogClose(down);
        down = null;
      },
      true
    );
    document.addEventListener(
      "cancel",
      (event) => {
        if (event.target.matches("dialog")) {
          event.preventDefault();
          requestDialogClose(event.target);
        }
      },
      true
    );
    document.addEventListener(
      "click",
      (event) => {
        const close = event.target.closest(
          '[data-close],.dialog-top button[aria-label="Close"]'
        );
        if (!close) return;
        const dialog2 = close.closest("dialog");
        if (!dialog2) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        requestDialogClose(dialog2);
      },
      true
    );
  }
  var baselines, guardedForms;
  var init_dialogs = __esm({
    "ui/dialogs.js"() {
      baselines = /* @__PURE__ */ new WeakMap();
      guardedForms = /* @__PURE__ */ new Set([
        "settings-form",
        "identity-form",
        "manage-form",
        "rnode-form"
      ]);
    }
  });

  // ui/activity.js
  function paint() {
    if (document.hidden) return;
    if (!indicator) {
      indicator = document.createElement("div");
      indicator.className = "activity-indicator";
      indicator.setAttribute("role", "status");
      indicator.setAttribute("aria-live", "polite");
      const label = document.createElement("span");
      label.className = "activity-label";
      const elapsed = document.createElement("span");
      elapsed.className = "activity-elapsed";
      elapsed.setAttribute("aria-hidden", "true");
      indicator.append(label, elapsed);
    }
    const entries = [...activities.values()];
    indicator.hidden = !entries.length;
    if (!entries.length) return;
    const dialogs = document.querySelectorAll("dialog[open]");
    const host = dialogs[dialogs.length - 1] || document.body;
    if (indicator.parentElement !== host) host.append(indicator);
    const latest2 = entries[entries.length - 1];
    indicator.querySelector(".activity-label").textContent = latest2.label + "\u2026";
    const seconds = Math.floor((Date.now() - latest2.started) / 1e3);
    indicator.querySelector(".activity-elapsed").textContent = seconds ? `${seconds}s` : "";
  }
  function beginActivity(label) {
    const id = Symbol();
    activities.set(id, { label, started: Date.now() });
    syncClock();
    return () => {
      activities.delete(id);
      paint();
      if (!activities.size) {
        clearInterval(clock);
        clock = null;
      }
    };
  }
  function syncClock() {
    clearInterval(clock);
    clock = null;
    if (!document.hidden) {
      paint();
      if (activities.size) clock = setInterval(paint, 1e3);
    }
  }
  var activities, indicator, clock;
  var init_activity = __esm({
    "ui/activity.js"() {
      activities = /* @__PURE__ */ new Map();
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", syncClock);
      }
    }
  });

  // ui/core.js
  function escapeHTML(value) {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return String(value).replace(
      /[&<>"']/g,
      (character) => replacements[character]
    );
  }
  async function apiResponse(path, body) {
    const send = () => fetch(
      `/api/${path}`,
      body === void 0 ? {
        headers: model.accessKey ? { Authorization: "Bearer " + model.accessKey } : {}
      } : {
        method: "POST",
        headers: {
          ...model.accessKey ? { Authorization: "Bearer " + model.accessKey } : {},
          "Content-Type": "application/json",
          "X-Cixnet-Token": model.token
        },
        body: JSON.stringify(body)
      }
    );
    const response = await send();
    if (body === void 0 || response.status !== 403) return response;
    if (!tokenRefresh) {
      tokenRefresh = (async () => {
        const stateResponse = await fetch("/api/state", {
          headers: model.accessKey ? { Authorization: "Bearer " + model.accessKey } : {}
        });
        if (!stateResponse.ok)
          throw new Error("Could not reconnect to the local service.");
        const state = await stateResponse.json();
        if (typeof state.token !== "string" || !state.token)
          throw new Error("Invalid service response.");
        model.token = state.token;
      })().finally(() => {
        tokenRefresh = null;
      });
    }
    await tokenRefresh;
    return send();
  }
  function api(path, body) {
    const label = body === void 0 ? null : actionLabels[path];
    const key2 = label ? JSON.stringify([path, body]) : null;
    if (key2 && pendingActions.has(key2)) return pendingActions.get(key2);
    const finish = label ? beginActivity(label) : () => {
    };
    const request = (async () => {
      try {
        const response = await apiResponse(path, body);
        const result = await response.json();
        if (!response.ok)
          throw new Error(
            result.error || "The local service rejected the request."
          );
        return result;
      } finally {
        finish();
        if (key2) pendingActions.delete(key2);
      }
    })();
    if (key2) pendingActions.set(key2, request);
    return request;
  }
  function showToast(message) {
    clearTimeout(toastTimer);
    $("toast").textContent = message;
    $("toast").classList.remove("hidden");
    toastTimer = setTimeout(() => $("toast").classList.add("hidden"), 3500);
  }
  function showDialog(id) {
    openDialog($(id));
  }
  function peerName(address) {
    return model.network.announces.find((entry) => entry.address === address)?.display_name || model.peerNames[address] || `${address.slice(0, 12)}\u2026`;
  }
  function shortTime(timestamp) {
    return new Date(timestamp * 1e3).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }
  function conversationTime(timestamp, now = /* @__PURE__ */ new Date()) {
    const date = new Date(timestamp * 1e3);
    if (!timestamp || !Number.isFinite(date.getTime())) return "";
    const day = (value) => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
    const age = (day(now) - day(date)) / 864e5;
    if (age === 0) return shortTime(timestamp);
    if (age === 1) return "Yesterday";
    if (age > 1 && age < 7)
      return date.toLocaleDateString([], { weekday: "short" });
    return date.toLocaleDateString([], {
      day: "numeric",
      month: "short",
      ...date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}
    });
  }
  var model, $, tokenRefresh, pendingActions, actionLabels, toastTimer;
  var init_core = __esm({
    "ui/core.js"() {
      init_dialogs();
      init_activity();
      model = {
        token: null,
        accessKey: new URLSearchParams(globalThis.location?.hash?.slice(1) || "").get(
          "client"
        ),
        profiles: [],
        settings: {},
        active: null,
        tab: "contacts",
        conversation: null,
        draftPeer: null,
        ownAddress: null,
        messages: [],
        pinnedContacts: [],
        chatPreferences: {},
        appearances: {},
        peerNames: {},
        network: { phase: "not_started", interfaces: [], announces: [], peers: 0 }
      };
      $ = (id) => document.getElementById(id);
      tokenRefresh = null;
      pendingActions = /* @__PURE__ */ new Map();
      actionLabels = {
        settings: "Saving settings",
        "messaging/send": "Submitting message",
        "messaging/forward": "Forwarding message",
        "messaging/react": "Sending reaction",
        "messaging/pin": "Saving conversation pin",
        "messaging/sync": "Checking mailboxes",
        "messaging/activate": "Opening identity",
        "messaging/block": "Updating contact",
        "history/import": "Restoring conversations",
        "backup/import": "Restoring profile",
        "identity/update": "Saving identity",
        "identities/announce": "Announcing identity",
        "dns/save": "Saving name server",
        "browser/bookmark": "Saving bookmark",
        "browser/external": "Opening external browser",
        "pairing/connect": "Connecting to phone",
        "pairing/invite": "Preparing pairing code",
        "stations/refresh": "Updating station list",
        "stations/import": "Importing stations"
      };
    }
  });

  // ui/text-drafts.js
  var TextDrafts;
  var init_text_drafts = __esm({
    "ui/text-drafts.js"() {
      TextDrafts = class {
        constructor(store = null) {
          this.store = store;
          this.pending = Promise.resolve();
          this.timer = null;
          this.changed = () => {
            clearTimeout(this.timer);
            this.timer = setTimeout(() => this.flush(), 400);
          };
          this.saved = /* @__PURE__ */ new Map();
          this.unsaved = /* @__PURE__ */ new Map();
          this.revision = 0;
          this.key = null;
          this.input = null;
        }
        select(key2, input) {
          if (this.key === key2 && this.input === input) return;
          this.flush();
          this.input?.removeEventListener?.("input", this.changed);
          const revision = ++this.revision;
          this.key = key2;
          this.input = input;
          input.value = key2 ? this.saved.get(key2) || "" : "";
          input.addEventListener?.("input", this.changed);
          if (key2 && this.store && !this.saved.has(key2) && !this.unsaved.has(key2)) {
            const initial = input.value;
            this.pending.then(() => this.store.load(key2)).then((text) => {
              if (revision !== this.revision || this.input !== input || input.value !== initial)
                return;
              this.saved.set(key2, text);
              input.value = text;
              if (typeof Event !== "undefined" && input.dispatchEvent)
                input.dispatchEvent(new Event("input"));
            }).catch((error) => {
              if (revision === this.revision) this.store.error(error);
            });
          }
        }
        write(key2, text) {
          if (text) this.saved.set(key2, text);
          else this.saved.delete(key2);
          if (this.key === key2) this.revision++;
          if (!this.store) return;
          const change = { text, failed: false };
          this.unsaved.set(key2, change);
          this.pending = this.pending.then(async () => {
            try {
              await this.store.save(key2, text);
              if (this.unsaved.get(key2) === change) this.unsaved.delete(key2);
            } catch (error) {
              change.failed = true;
              this.store.error(error);
            }
          });
        }
        flush() {
          clearTimeout(this.timer);
          if (this.key && this.input && this.input.value !== (this.saved.get(this.key) || ""))
            this.write(this.key, this.input.value);
          for (const [key2, change] of this.unsaved) {
            if (change.failed) this.write(key2, change.text);
          }
          return this.pending;
        }
        sent(key2, text) {
          if (this.key === key2) {
            if (this.input.value === text) this.input.value = "";
            this.write(key2, this.input.value);
            return;
          }
          if (this.saved.get(key2) === text) this.write(key2, "");
        }
        remove(key2) {
          this.write(key2, "");
          if (this.key === key2 && this.input) this.input.value = "";
        }
        clear() {
          this.flush();
          this.input?.removeEventListener?.("input", this.changed);
          this.revision++;
          this.unsaved.clear();
          this.saved.clear();
          this.key = this.input = null;
        }
      };
    }
  });

  // ui/saved-drafts.js
  var saved_drafts_exports = {};
  __export(saved_drafts_exports, {
    flushDrafts: () => flushDrafts,
    savedDrafts: () => savedDrafts
  });
  function savedDrafts() {
    const drafts = new TextDrafts({
      load: async (key2) => (await api("messaging/draft/get", { owner: JSON.parse(key2)[0], key: key2 })).text,
      save: (key2, text) => api("messaging/draft/save", { owner: JSON.parse(key2)[0], key: key2, text }),
      error: (error) => showToast(`Could not save or restore draft: ${error.message}`)
    });
    composers.add(drafts);
    return drafts;
  }
  function flushDrafts() {
    return Promise.all([...composers].map((drafts) => drafts.flush()));
  }
  var composers;
  var init_saved_drafts = __esm({
    "ui/saved-drafts.js"() {
      init_core();
      init_text_drafts();
      composers = /* @__PURE__ */ new Set();
      globalThis.document?.addEventListener("visibilitychange", () => {
        if (document.hidden) flushDrafts();
      });
      globalThis.window?.addEventListener("pagehide", flushDrafts);
    }
  });

  // ui/vendor/qrcode.cjs
  var require_qrcode = __commonJS({
    "ui/vendor/qrcode.cjs"(exports, module) {
      var qrcode = (function() {
        var qrcode2 = function(typeNumber, errorCorrectionLevel) {
          var PAD0 = 236;
          var PAD1 = 17;
          var _typeNumber = typeNumber;
          var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
          var _modules = null;
          var _moduleCount = 0;
          var _dataCache = null;
          var _dataList = [];
          var _this = {};
          var makeImpl = function(test, maskPattern) {
            _moduleCount = _typeNumber * 4 + 17;
            _modules = (function(moduleCount) {
              var modules = new Array(moduleCount);
              for (var row = 0; row < moduleCount; row += 1) {
                modules[row] = new Array(moduleCount);
                for (var col = 0; col < moduleCount; col += 1) {
                  modules[row][col] = null;
                }
              }
              return modules;
            })(_moduleCount);
            setupPositionProbePattern(0, 0);
            setupPositionProbePattern(_moduleCount - 7, 0);
            setupPositionProbePattern(0, _moduleCount - 7);
            setupPositionAdjustPattern();
            setupTimingPattern();
            setupTypeInfo(test, maskPattern);
            if (_typeNumber >= 7) {
              setupTypeNumber(test);
            }
            if (_dataCache == null) {
              _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
            }
            mapData(_dataCache, maskPattern);
          };
          var setupPositionProbePattern = function(row, col) {
            for (var r = -1; r <= 7; r += 1) {
              if (row + r <= -1 || _moduleCount <= row + r) continue;
              for (var c = -1; c <= 7; c += 1) {
                if (col + c <= -1 || _moduleCount <= col + c) continue;
                if (0 <= r && r <= 6 && (c == 0 || c == 6) || 0 <= c && c <= 6 && (r == 0 || r == 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
                  _modules[row + r][col + c] = true;
                } else {
                  _modules[row + r][col + c] = false;
                }
              }
            }
          };
          var getBestMaskPattern = function() {
            var minLostPoint = 0;
            var pattern = 0;
            for (var i = 0; i < 8; i += 1) {
              makeImpl(true, i);
              var lostPoint = QRUtil.getLostPoint(_this);
              if (i == 0 || minLostPoint > lostPoint) {
                minLostPoint = lostPoint;
                pattern = i;
              }
            }
            return pattern;
          };
          var setupTimingPattern = function() {
            for (var r = 8; r < _moduleCount - 8; r += 1) {
              if (_modules[r][6] != null) {
                continue;
              }
              _modules[r][6] = r % 2 == 0;
            }
            for (var c = 8; c < _moduleCount - 8; c += 1) {
              if (_modules[6][c] != null) {
                continue;
              }
              _modules[6][c] = c % 2 == 0;
            }
          };
          var setupPositionAdjustPattern = function() {
            var pos = QRUtil.getPatternPosition(_typeNumber);
            for (var i = 0; i < pos.length; i += 1) {
              for (var j = 0; j < pos.length; j += 1) {
                var row = pos[i];
                var col = pos[j];
                if (_modules[row][col] != null) {
                  continue;
                }
                for (var r = -2; r <= 2; r += 1) {
                  for (var c = -2; c <= 2; c += 1) {
                    if (r == -2 || r == 2 || c == -2 || c == 2 || r == 0 && c == 0) {
                      _modules[row + r][col + c] = true;
                    } else {
                      _modules[row + r][col + c] = false;
                    }
                  }
                }
              }
            }
          };
          var setupTypeNumber = function(test) {
            var bits = QRUtil.getBCHTypeNumber(_typeNumber);
            for (var i = 0; i < 18; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
            }
            for (var i = 0; i < 18; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
            }
          };
          var setupTypeInfo = function(test, maskPattern) {
            var data = _errorCorrectionLevel << 3 | maskPattern;
            var bits = QRUtil.getBCHTypeInfo(data);
            for (var i = 0; i < 15; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              if (i < 6) {
                _modules[i][8] = mod;
              } else if (i < 8) {
                _modules[i + 1][8] = mod;
              } else {
                _modules[_moduleCount - 15 + i][8] = mod;
              }
            }
            for (var i = 0; i < 15; i += 1) {
              var mod = !test && (bits >> i & 1) == 1;
              if (i < 8) {
                _modules[8][_moduleCount - i - 1] = mod;
              } else if (i < 9) {
                _modules[8][15 - i - 1 + 1] = mod;
              } else {
                _modules[8][15 - i - 1] = mod;
              }
            }
            _modules[_moduleCount - 8][8] = !test;
          };
          var mapData = function(data, maskPattern) {
            var inc = -1;
            var row = _moduleCount - 1;
            var bitIndex = 7;
            var byteIndex = 0;
            var maskFunc = QRUtil.getMaskFunction(maskPattern);
            for (var col = _moduleCount - 1; col > 0; col -= 2) {
              if (col == 6) col -= 1;
              while (true) {
                for (var c = 0; c < 2; c += 1) {
                  if (_modules[row][col - c] == null) {
                    var dark = false;
                    if (byteIndex < data.length) {
                      dark = (data[byteIndex] >>> bitIndex & 1) == 1;
                    }
                    var mask = maskFunc(row, col - c);
                    if (mask) {
                      dark = !dark;
                    }
                    _modules[row][col - c] = dark;
                    bitIndex -= 1;
                    if (bitIndex == -1) {
                      byteIndex += 1;
                      bitIndex = 7;
                    }
                  }
                }
                row += inc;
                if (row < 0 || _moduleCount <= row) {
                  row -= inc;
                  inc = -inc;
                  break;
                }
              }
            }
          };
          var createBytes = function(buffer, rsBlocks) {
            var offset = 0;
            var maxDcCount = 0;
            var maxEcCount = 0;
            var dcdata = new Array(rsBlocks.length);
            var ecdata = new Array(rsBlocks.length);
            for (var r = 0; r < rsBlocks.length; r += 1) {
              var dcCount = rsBlocks[r].dataCount;
              var ecCount = rsBlocks[r].totalCount - dcCount;
              maxDcCount = Math.max(maxDcCount, dcCount);
              maxEcCount = Math.max(maxEcCount, ecCount);
              dcdata[r] = new Array(dcCount);
              for (var i = 0; i < dcdata[r].length; i += 1) {
                dcdata[r][i] = 255 & buffer.getBuffer()[i + offset];
              }
              offset += dcCount;
              var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
              var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);
              var modPoly = rawPoly.mod(rsPoly);
              ecdata[r] = new Array(rsPoly.getLength() - 1);
              for (var i = 0; i < ecdata[r].length; i += 1) {
                var modIndex = i + modPoly.getLength() - ecdata[r].length;
                ecdata[r][i] = modIndex >= 0 ? modPoly.getAt(modIndex) : 0;
              }
            }
            var totalCodeCount = 0;
            for (var i = 0; i < rsBlocks.length; i += 1) {
              totalCodeCount += rsBlocks[i].totalCount;
            }
            var data = new Array(totalCodeCount);
            var index = 0;
            for (var i = 0; i < maxDcCount; i += 1) {
              for (var r = 0; r < rsBlocks.length; r += 1) {
                if (i < dcdata[r].length) {
                  data[index] = dcdata[r][i];
                  index += 1;
                }
              }
            }
            for (var i = 0; i < maxEcCount; i += 1) {
              for (var r = 0; r < rsBlocks.length; r += 1) {
                if (i < ecdata[r].length) {
                  data[index] = ecdata[r][i];
                  index += 1;
                }
              }
            }
            return data;
          };
          var createData = function(typeNumber2, errorCorrectionLevel2, dataList) {
            var rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, errorCorrectionLevel2);
            var buffer = qrBitBuffer();
            for (var i = 0; i < dataList.length; i += 1) {
              var data = dataList[i];
              buffer.put(data.getMode(), 4);
              buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
              data.write(buffer);
            }
            var totalDataCount = 0;
            for (var i = 0; i < rsBlocks.length; i += 1) {
              totalDataCount += rsBlocks[i].dataCount;
            }
            if (buffer.getLengthInBits() > totalDataCount * 8) {
              throw "code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")";
            }
            if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
              buffer.put(0, 4);
            }
            while (buffer.getLengthInBits() % 8 != 0) {
              buffer.putBit(false);
            }
            while (true) {
              if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
              }
              buffer.put(PAD0, 8);
              if (buffer.getLengthInBits() >= totalDataCount * 8) {
                break;
              }
              buffer.put(PAD1, 8);
            }
            return createBytes(buffer, rsBlocks);
          };
          _this.addData = function(data, mode) {
            mode = mode || "Byte";
            var newData = null;
            switch (mode) {
              case "Numeric":
                newData = qrNumber(data);
                break;
              case "Alphanumeric":
                newData = qrAlphaNum(data);
                break;
              case "Byte":
                newData = qr8BitByte(data);
                break;
              case "Kanji":
                newData = qrKanji(data);
                break;
              default:
                throw "mode:" + mode;
            }
            _dataList.push(newData);
            _dataCache = null;
          };
          _this.isDark = function(row, col) {
            if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
              throw row + "," + col;
            }
            return _modules[row][col];
          };
          _this.getModuleCount = function() {
            return _moduleCount;
          };
          _this.make = function() {
            if (_typeNumber < 1) {
              var typeNumber2 = 1;
              for (; typeNumber2 < 40; typeNumber2++) {
                var rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, _errorCorrectionLevel);
                var buffer = qrBitBuffer();
                for (var i = 0; i < _dataList.length; i++) {
                  var data = _dataList[i];
                  buffer.put(data.getMode(), 4);
                  buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
                  data.write(buffer);
                }
                var totalDataCount = 0;
                for (var i = 0; i < rsBlocks.length; i++) {
                  totalDataCount += rsBlocks[i].dataCount;
                }
                if (buffer.getLengthInBits() <= totalDataCount * 8) {
                  break;
                }
              }
              _typeNumber = typeNumber2;
            }
            makeImpl(false, getBestMaskPattern());
          };
          _this.createTableTag = function(cellSize, margin) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var qrHtml = "";
            qrHtml += '<table style="';
            qrHtml += " border-width: 0px; border-style: none;";
            qrHtml += " border-collapse: collapse;";
            qrHtml += " padding: 0px; margin: " + margin + "px;";
            qrHtml += '">';
            qrHtml += "<tbody>";
            for (var r = 0; r < _this.getModuleCount(); r += 1) {
              qrHtml += "<tr>";
              for (var c = 0; c < _this.getModuleCount(); c += 1) {
                qrHtml += '<td style="';
                qrHtml += " border-width: 0px; border-style: none;";
                qrHtml += " border-collapse: collapse;";
                qrHtml += " padding: 0px; margin: 0px;";
                qrHtml += " width: " + cellSize + "px;";
                qrHtml += " height: " + cellSize + "px;";
                qrHtml += " background-color: ";
                qrHtml += _this.isDark(r, c) ? "#000000" : "#ffffff";
                qrHtml += ";";
                qrHtml += '"/>';
              }
              qrHtml += "</tr>";
            }
            qrHtml += "</tbody>";
            qrHtml += "</table>";
            return qrHtml;
          };
          _this.createSvgTag = function(cellSize, margin, alt, title) {
            var opts = {};
            if (typeof arguments[0] == "object") {
              opts = arguments[0];
              cellSize = opts.cellSize;
              margin = opts.margin;
              alt = opts.alt;
              title = opts.title;
            }
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            alt = typeof alt === "string" ? { text: alt } : alt || {};
            alt.text = alt.text || null;
            alt.id = alt.text ? alt.id || "qrcode-description" : null;
            title = typeof title === "string" ? { text: title } : title || {};
            title.text = title.text || null;
            title.id = title.text ? title.id || "qrcode-title" : null;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var c, mc, r, mr, qrSvg = "", rect;
            rect = "l" + cellSize + ",0 0," + cellSize + " -" + cellSize + ",0 0,-" + cellSize + "z ";
            qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
            qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : "";
            qrSvg += ' viewBox="0 0 ' + size + " " + size + '" ';
            qrSvg += ' preserveAspectRatio="xMinYMin meet"';
            qrSvg += title.text || alt.text ? ' role="img" aria-labelledby="' + escapeXml([title.id, alt.id].join(" ").trim()) + '"' : "";
            qrSvg += ">";
            qrSvg += title.text ? '<title id="' + escapeXml(title.id) + '">' + escapeXml(title.text) + "</title>" : "";
            qrSvg += alt.text ? '<description id="' + escapeXml(alt.id) + '">' + escapeXml(alt.text) + "</description>" : "";
            qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
            qrSvg += '<path d="';
            for (r = 0; r < _this.getModuleCount(); r += 1) {
              mr = r * cellSize + margin;
              for (c = 0; c < _this.getModuleCount(); c += 1) {
                if (_this.isDark(r, c)) {
                  mc = c * cellSize + margin;
                  qrSvg += "M" + mc + "," + mr + rect;
                }
              }
            }
            qrSvg += '" stroke="transparent" fill="black"/>';
            qrSvg += "</svg>";
            return qrSvg;
          };
          _this.createDataURL = function(cellSize, margin) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size - margin;
            return createDataURL(size, size, function(x, y) {
              if (min <= x && x < max && min <= y && y < max) {
                var c = Math.floor((x - min) / cellSize);
                var r = Math.floor((y - min) / cellSize);
                return _this.isDark(r, c) ? 0 : 1;
              } else {
                return 1;
              }
            });
          };
          _this.createImgTag = function(cellSize, margin, alt) {
            cellSize = cellSize || 2;
            margin = typeof margin == "undefined" ? cellSize * 4 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var img = "";
            img += "<img";
            img += ' src="';
            img += _this.createDataURL(cellSize, margin);
            img += '"';
            img += ' width="';
            img += size;
            img += '"';
            img += ' height="';
            img += size;
            img += '"';
            if (alt) {
              img += ' alt="';
              img += escapeXml(alt);
              img += '"';
            }
            img += "/>";
            return img;
          };
          var escapeXml = function(s) {
            var escaped = "";
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charAt(i);
              switch (c) {
                case "<":
                  escaped += "&lt;";
                  break;
                case ">":
                  escaped += "&gt;";
                  break;
                case "&":
                  escaped += "&amp;";
                  break;
                case '"':
                  escaped += "&quot;";
                  break;
                default:
                  escaped += c;
                  break;
              }
            }
            return escaped;
          };
          var _createHalfASCII = function(margin) {
            var cellSize = 1;
            margin = typeof margin == "undefined" ? cellSize * 2 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size - margin;
            var y, x, r1, r2, p;
            var blocks = {
              "\u2588\u2588": "\u2588",
              "\u2588 ": "\u2580",
              " \u2588": "\u2584",
              "  ": " "
            };
            var blocksLastLineNoMargin = {
              "\u2588\u2588": "\u2580",
              "\u2588 ": "\u2580",
              " \u2588": " ",
              "  ": " "
            };
            var ascii = "";
            for (y = 0; y < size; y += 2) {
              r1 = Math.floor((y - min) / cellSize);
              r2 = Math.floor((y + 1 - min) / cellSize);
              for (x = 0; x < size; x += 1) {
                p = "\u2588";
                if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
                  p = " ";
                }
                if (min <= x && x < max && min <= y + 1 && y + 1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
                  p += " ";
                } else {
                  p += "\u2588";
                }
                ascii += margin < 1 && y + 1 >= max ? blocksLastLineNoMargin[p] : blocks[p];
              }
              ascii += "\n";
            }
            if (size % 2 && margin > 0) {
              return ascii.substring(0, ascii.length - size - 1) + Array(size + 1).join("\u2580");
            }
            return ascii.substring(0, ascii.length - 1);
          };
          _this.createASCII = function(cellSize, margin) {
            cellSize = cellSize || 1;
            if (cellSize < 2) {
              return _createHalfASCII(margin);
            }
            cellSize -= 1;
            margin = typeof margin == "undefined" ? cellSize * 2 : margin;
            var size = _this.getModuleCount() * cellSize + margin * 2;
            var min = margin;
            var max = size - margin;
            var y, x, r, p;
            var white = Array(cellSize + 1).join("\u2588\u2588");
            var black = Array(cellSize + 1).join("  ");
            var ascii = "";
            var line = "";
            for (y = 0; y < size; y += 1) {
              r = Math.floor((y - min) / cellSize);
              line = "";
              for (x = 0; x < size; x += 1) {
                p = 1;
                if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
                  p = 0;
                }
                line += p ? white : black;
              }
              for (r = 0; r < cellSize; r += 1) {
                ascii += line + "\n";
              }
            }
            return ascii.substring(0, ascii.length - 1);
          };
          _this.renderTo2dContext = function(context, cellSize) {
            cellSize = cellSize || 2;
            var length = _this.getModuleCount();
            for (var row = 0; row < length; row++) {
              for (var col = 0; col < length; col++) {
                context.fillStyle = _this.isDark(row, col) ? "black" : "white";
                context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
              }
            }
          };
          return _this;
        };
        qrcode2.stringToBytesFuncs = {
          "default": function(s) {
            var bytes = [];
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charCodeAt(i);
              bytes.push(c & 255);
            }
            return bytes;
          }
        };
        qrcode2.stringToBytes = qrcode2.stringToBytesFuncs["default"];
        qrcode2.createStringToBytes = function(unicodeData, numChars) {
          var unicodeMap = (function() {
            var bin = base64DecodeInputStream(unicodeData);
            var read = function() {
              var b = bin.read();
              if (b == -1) throw "eof";
              return b;
            };
            var count = 0;
            var unicodeMap2 = {};
            while (true) {
              var b0 = bin.read();
              if (b0 == -1) break;
              var b1 = read();
              var b2 = read();
              var b3 = read();
              var k = String.fromCharCode(b0 << 8 | b1);
              var v = b2 << 8 | b3;
              unicodeMap2[k] = v;
              count += 1;
            }
            if (count != numChars) {
              throw count + " != " + numChars;
            }
            return unicodeMap2;
          })();
          var unknownChar = "?".charCodeAt(0);
          return function(s) {
            var bytes = [];
            for (var i = 0; i < s.length; i += 1) {
              var c = s.charCodeAt(i);
              if (c < 128) {
                bytes.push(c);
              } else {
                var b = unicodeMap[s.charAt(i)];
                if (typeof b == "number") {
                  if ((b & 255) == b) {
                    bytes.push(b);
                  } else {
                    bytes.push(b >>> 8);
                    bytes.push(b & 255);
                  }
                } else {
                  bytes.push(unknownChar);
                }
              }
            }
            return bytes;
          };
        };
        var QRMode = {
          MODE_NUMBER: 1 << 0,
          MODE_ALPHA_NUM: 1 << 1,
          MODE_8BIT_BYTE: 1 << 2,
          MODE_KANJI: 1 << 3
        };
        var QRErrorCorrectionLevel = {
          L: 1,
          M: 0,
          Q: 3,
          H: 2
        };
        var QRMaskPattern = {
          PATTERN000: 0,
          PATTERN001: 1,
          PATTERN010: 2,
          PATTERN011: 3,
          PATTERN100: 4,
          PATTERN101: 5,
          PATTERN110: 6,
          PATTERN111: 7
        };
        var QRUtil = (function() {
          var PATTERN_POSITION_TABLE = [
            [],
            [6, 18],
            [6, 22],
            [6, 26],
            [6, 30],
            [6, 34],
            [6, 22, 38],
            [6, 24, 42],
            [6, 26, 46],
            [6, 28, 50],
            [6, 30, 54],
            [6, 32, 58],
            [6, 34, 62],
            [6, 26, 46, 66],
            [6, 26, 48, 70],
            [6, 26, 50, 74],
            [6, 30, 54, 78],
            [6, 30, 56, 82],
            [6, 30, 58, 86],
            [6, 34, 62, 90],
            [6, 28, 50, 72, 94],
            [6, 26, 50, 74, 98],
            [6, 30, 54, 78, 102],
            [6, 28, 54, 80, 106],
            [6, 32, 58, 84, 110],
            [6, 30, 58, 86, 114],
            [6, 34, 62, 90, 118],
            [6, 26, 50, 74, 98, 122],
            [6, 30, 54, 78, 102, 126],
            [6, 26, 52, 78, 104, 130],
            [6, 30, 56, 82, 108, 134],
            [6, 34, 60, 86, 112, 138],
            [6, 30, 58, 86, 114, 142],
            [6, 34, 62, 90, 118, 146],
            [6, 30, 54, 78, 102, 126, 150],
            [6, 24, 50, 76, 102, 128, 154],
            [6, 28, 54, 80, 106, 132, 158],
            [6, 32, 58, 84, 110, 136, 162],
            [6, 26, 54, 82, 110, 138, 166],
            [6, 30, 58, 86, 114, 142, 170]
          ];
          var G15 = 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0;
          var G18 = 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0;
          var G15_MASK = 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1;
          var _this = {};
          var getBCHDigit = function(data) {
            var digit = 0;
            while (data != 0) {
              digit += 1;
              data >>>= 1;
            }
            return digit;
          };
          _this.getBCHTypeInfo = function(data) {
            var d = data << 10;
            while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
              d ^= G15 << getBCHDigit(d) - getBCHDigit(G15);
            }
            return (data << 10 | d) ^ G15_MASK;
          };
          _this.getBCHTypeNumber = function(data) {
            var d = data << 12;
            while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
              d ^= G18 << getBCHDigit(d) - getBCHDigit(G18);
            }
            return data << 12 | d;
          };
          _this.getPatternPosition = function(typeNumber) {
            return PATTERN_POSITION_TABLE[typeNumber - 1];
          };
          _this.getMaskFunction = function(maskPattern) {
            switch (maskPattern) {
              case QRMaskPattern.PATTERN000:
                return function(i, j) {
                  return (i + j) % 2 == 0;
                };
              case QRMaskPattern.PATTERN001:
                return function(i, j) {
                  return i % 2 == 0;
                };
              case QRMaskPattern.PATTERN010:
                return function(i, j) {
                  return j % 3 == 0;
                };
              case QRMaskPattern.PATTERN011:
                return function(i, j) {
                  return (i + j) % 3 == 0;
                };
              case QRMaskPattern.PATTERN100:
                return function(i, j) {
                  return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 == 0;
                };
              case QRMaskPattern.PATTERN101:
                return function(i, j) {
                  return i * j % 2 + i * j % 3 == 0;
                };
              case QRMaskPattern.PATTERN110:
                return function(i, j) {
                  return (i * j % 2 + i * j % 3) % 2 == 0;
                };
              case QRMaskPattern.PATTERN111:
                return function(i, j) {
                  return (i * j % 3 + (i + j) % 2) % 2 == 0;
                };
              default:
                throw "bad maskPattern:" + maskPattern;
            }
          };
          _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
            var a = qrPolynomial([1], 0);
            for (var i = 0; i < errorCorrectLength; i += 1) {
              a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0));
            }
            return a;
          };
          _this.getLengthInBits = function(mode, type) {
            if (1 <= type && type < 10) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 10;
                case QRMode.MODE_ALPHA_NUM:
                  return 9;
                case QRMode.MODE_8BIT_BYTE:
                  return 8;
                case QRMode.MODE_KANJI:
                  return 8;
                default:
                  throw "mode:" + mode;
              }
            } else if (type < 27) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 12;
                case QRMode.MODE_ALPHA_NUM:
                  return 11;
                case QRMode.MODE_8BIT_BYTE:
                  return 16;
                case QRMode.MODE_KANJI:
                  return 10;
                default:
                  throw "mode:" + mode;
              }
            } else if (type < 41) {
              switch (mode) {
                case QRMode.MODE_NUMBER:
                  return 14;
                case QRMode.MODE_ALPHA_NUM:
                  return 13;
                case QRMode.MODE_8BIT_BYTE:
                  return 16;
                case QRMode.MODE_KANJI:
                  return 12;
                default:
                  throw "mode:" + mode;
              }
            } else {
              throw "type:" + type;
            }
          };
          _this.getLostPoint = function(qrcode3) {
            var moduleCount = qrcode3.getModuleCount();
            var lostPoint = 0;
            for (var row = 0; row < moduleCount; row += 1) {
              for (var col = 0; col < moduleCount; col += 1) {
                var sameCount = 0;
                var dark = qrcode3.isDark(row, col);
                for (var r = -1; r <= 1; r += 1) {
                  if (row + r < 0 || moduleCount <= row + r) {
                    continue;
                  }
                  for (var c = -1; c <= 1; c += 1) {
                    if (col + c < 0 || moduleCount <= col + c) {
                      continue;
                    }
                    if (r == 0 && c == 0) {
                      continue;
                    }
                    if (dark == qrcode3.isDark(row + r, col + c)) {
                      sameCount += 1;
                    }
                  }
                }
                if (sameCount > 5) {
                  lostPoint += 3 + sameCount - 5;
                }
              }
            }
            ;
            for (var row = 0; row < moduleCount - 1; row += 1) {
              for (var col = 0; col < moduleCount - 1; col += 1) {
                var count = 0;
                if (qrcode3.isDark(row, col)) count += 1;
                if (qrcode3.isDark(row + 1, col)) count += 1;
                if (qrcode3.isDark(row, col + 1)) count += 1;
                if (qrcode3.isDark(row + 1, col + 1)) count += 1;
                if (count == 0 || count == 4) {
                  lostPoint += 3;
                }
              }
            }
            for (var row = 0; row < moduleCount; row += 1) {
              for (var col = 0; col < moduleCount - 6; col += 1) {
                if (qrcode3.isDark(row, col) && !qrcode3.isDark(row, col + 1) && qrcode3.isDark(row, col + 2) && qrcode3.isDark(row, col + 3) && qrcode3.isDark(row, col + 4) && !qrcode3.isDark(row, col + 5) && qrcode3.isDark(row, col + 6)) {
                  lostPoint += 40;
                }
              }
            }
            for (var col = 0; col < moduleCount; col += 1) {
              for (var row = 0; row < moduleCount - 6; row += 1) {
                if (qrcode3.isDark(row, col) && !qrcode3.isDark(row + 1, col) && qrcode3.isDark(row + 2, col) && qrcode3.isDark(row + 3, col) && qrcode3.isDark(row + 4, col) && !qrcode3.isDark(row + 5, col) && qrcode3.isDark(row + 6, col)) {
                  lostPoint += 40;
                }
              }
            }
            var darkCount = 0;
            for (var col = 0; col < moduleCount; col += 1) {
              for (var row = 0; row < moduleCount; row += 1) {
                if (qrcode3.isDark(row, col)) {
                  darkCount += 1;
                }
              }
            }
            var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
            lostPoint += ratio * 10;
            return lostPoint;
          };
          return _this;
        })();
        var QRMath = (function() {
          var EXP_TABLE = new Array(256);
          var LOG_TABLE = new Array(256);
          for (var i = 0; i < 8; i += 1) {
            EXP_TABLE[i] = 1 << i;
          }
          for (var i = 8; i < 256; i += 1) {
            EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
          }
          for (var i = 0; i < 255; i += 1) {
            LOG_TABLE[EXP_TABLE[i]] = i;
          }
          var _this = {};
          _this.glog = function(n) {
            if (n < 1) {
              throw "glog(" + n + ")";
            }
            return LOG_TABLE[n];
          };
          _this.gexp = function(n) {
            while (n < 0) {
              n += 255;
            }
            while (n >= 256) {
              n -= 255;
            }
            return EXP_TABLE[n];
          };
          return _this;
        })();
        function qrPolynomial(num, shift) {
          if (typeof num.length == "undefined") {
            throw num.length + "/" + shift;
          }
          var _num = (function() {
            var offset = 0;
            while (offset < num.length && num[offset] == 0) {
              offset += 1;
            }
            var _num2 = new Array(num.length - offset + shift);
            for (var i = 0; i < num.length - offset; i += 1) {
              _num2[i] = num[i + offset];
            }
            return _num2;
          })();
          var _this = {};
          _this.getAt = function(index) {
            return _num[index];
          };
          _this.getLength = function() {
            return _num.length;
          };
          _this.multiply = function(e) {
            var num2 = new Array(_this.getLength() + e.getLength() - 1);
            for (var i = 0; i < _this.getLength(); i += 1) {
              for (var j = 0; j < e.getLength(); j += 1) {
                num2[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i)) + QRMath.glog(e.getAt(j)));
              }
            }
            return qrPolynomial(num2, 0);
          };
          _this.mod = function(e) {
            if (_this.getLength() - e.getLength() < 0) {
              return _this;
            }
            var ratio = QRMath.glog(_this.getAt(0)) - QRMath.glog(e.getAt(0));
            var num2 = new Array(_this.getLength());
            for (var i = 0; i < _this.getLength(); i += 1) {
              num2[i] = _this.getAt(i);
            }
            for (var i = 0; i < e.getLength(); i += 1) {
              num2[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i)) + ratio);
            }
            return qrPolynomial(num2, 0).mod(e);
          };
          return _this;
        }
        ;
        var QRRSBlock = (function() {
          var RS_BLOCK_TABLE = [
            // L
            // M
            // Q
            // H
            // 1
            [1, 26, 19],
            [1, 26, 16],
            [1, 26, 13],
            [1, 26, 9],
            // 2
            [1, 44, 34],
            [1, 44, 28],
            [1, 44, 22],
            [1, 44, 16],
            // 3
            [1, 70, 55],
            [1, 70, 44],
            [2, 35, 17],
            [2, 35, 13],
            // 4
            [1, 100, 80],
            [2, 50, 32],
            [2, 50, 24],
            [4, 25, 9],
            // 5
            [1, 134, 108],
            [2, 67, 43],
            [2, 33, 15, 2, 34, 16],
            [2, 33, 11, 2, 34, 12],
            // 6
            [2, 86, 68],
            [4, 43, 27],
            [4, 43, 19],
            [4, 43, 15],
            // 7
            [2, 98, 78],
            [4, 49, 31],
            [2, 32, 14, 4, 33, 15],
            [4, 39, 13, 1, 40, 14],
            // 8
            [2, 121, 97],
            [2, 60, 38, 2, 61, 39],
            [4, 40, 18, 2, 41, 19],
            [4, 40, 14, 2, 41, 15],
            // 9
            [2, 146, 116],
            [3, 58, 36, 2, 59, 37],
            [4, 36, 16, 4, 37, 17],
            [4, 36, 12, 4, 37, 13],
            // 10
            [2, 86, 68, 2, 87, 69],
            [4, 69, 43, 1, 70, 44],
            [6, 43, 19, 2, 44, 20],
            [6, 43, 15, 2, 44, 16],
            // 11
            [4, 101, 81],
            [1, 80, 50, 4, 81, 51],
            [4, 50, 22, 4, 51, 23],
            [3, 36, 12, 8, 37, 13],
            // 12
            [2, 116, 92, 2, 117, 93],
            [6, 58, 36, 2, 59, 37],
            [4, 46, 20, 6, 47, 21],
            [7, 42, 14, 4, 43, 15],
            // 13
            [4, 133, 107],
            [8, 59, 37, 1, 60, 38],
            [8, 44, 20, 4, 45, 21],
            [12, 33, 11, 4, 34, 12],
            // 14
            [3, 145, 115, 1, 146, 116],
            [4, 64, 40, 5, 65, 41],
            [11, 36, 16, 5, 37, 17],
            [11, 36, 12, 5, 37, 13],
            // 15
            [5, 109, 87, 1, 110, 88],
            [5, 65, 41, 5, 66, 42],
            [5, 54, 24, 7, 55, 25],
            [11, 36, 12, 7, 37, 13],
            // 16
            [5, 122, 98, 1, 123, 99],
            [7, 73, 45, 3, 74, 46],
            [15, 43, 19, 2, 44, 20],
            [3, 45, 15, 13, 46, 16],
            // 17
            [1, 135, 107, 5, 136, 108],
            [10, 74, 46, 1, 75, 47],
            [1, 50, 22, 15, 51, 23],
            [2, 42, 14, 17, 43, 15],
            // 18
            [5, 150, 120, 1, 151, 121],
            [9, 69, 43, 4, 70, 44],
            [17, 50, 22, 1, 51, 23],
            [2, 42, 14, 19, 43, 15],
            // 19
            [3, 141, 113, 4, 142, 114],
            [3, 70, 44, 11, 71, 45],
            [17, 47, 21, 4, 48, 22],
            [9, 39, 13, 16, 40, 14],
            // 20
            [3, 135, 107, 5, 136, 108],
            [3, 67, 41, 13, 68, 42],
            [15, 54, 24, 5, 55, 25],
            [15, 43, 15, 10, 44, 16],
            // 21
            [4, 144, 116, 4, 145, 117],
            [17, 68, 42],
            [17, 50, 22, 6, 51, 23],
            [19, 46, 16, 6, 47, 17],
            // 22
            [2, 139, 111, 7, 140, 112],
            [17, 74, 46],
            [7, 54, 24, 16, 55, 25],
            [34, 37, 13],
            // 23
            [4, 151, 121, 5, 152, 122],
            [4, 75, 47, 14, 76, 48],
            [11, 54, 24, 14, 55, 25],
            [16, 45, 15, 14, 46, 16],
            // 24
            [6, 147, 117, 4, 148, 118],
            [6, 73, 45, 14, 74, 46],
            [11, 54, 24, 16, 55, 25],
            [30, 46, 16, 2, 47, 17],
            // 25
            [8, 132, 106, 4, 133, 107],
            [8, 75, 47, 13, 76, 48],
            [7, 54, 24, 22, 55, 25],
            [22, 45, 15, 13, 46, 16],
            // 26
            [10, 142, 114, 2, 143, 115],
            [19, 74, 46, 4, 75, 47],
            [28, 50, 22, 6, 51, 23],
            [33, 46, 16, 4, 47, 17],
            // 27
            [8, 152, 122, 4, 153, 123],
            [22, 73, 45, 3, 74, 46],
            [8, 53, 23, 26, 54, 24],
            [12, 45, 15, 28, 46, 16],
            // 28
            [3, 147, 117, 10, 148, 118],
            [3, 73, 45, 23, 74, 46],
            [4, 54, 24, 31, 55, 25],
            [11, 45, 15, 31, 46, 16],
            // 29
            [7, 146, 116, 7, 147, 117],
            [21, 73, 45, 7, 74, 46],
            [1, 53, 23, 37, 54, 24],
            [19, 45, 15, 26, 46, 16],
            // 30
            [5, 145, 115, 10, 146, 116],
            [19, 75, 47, 10, 76, 48],
            [15, 54, 24, 25, 55, 25],
            [23, 45, 15, 25, 46, 16],
            // 31
            [13, 145, 115, 3, 146, 116],
            [2, 74, 46, 29, 75, 47],
            [42, 54, 24, 1, 55, 25],
            [23, 45, 15, 28, 46, 16],
            // 32
            [17, 145, 115],
            [10, 74, 46, 23, 75, 47],
            [10, 54, 24, 35, 55, 25],
            [19, 45, 15, 35, 46, 16],
            // 33
            [17, 145, 115, 1, 146, 116],
            [14, 74, 46, 21, 75, 47],
            [29, 54, 24, 19, 55, 25],
            [11, 45, 15, 46, 46, 16],
            // 34
            [13, 145, 115, 6, 146, 116],
            [14, 74, 46, 23, 75, 47],
            [44, 54, 24, 7, 55, 25],
            [59, 46, 16, 1, 47, 17],
            // 35
            [12, 151, 121, 7, 152, 122],
            [12, 75, 47, 26, 76, 48],
            [39, 54, 24, 14, 55, 25],
            [22, 45, 15, 41, 46, 16],
            // 36
            [6, 151, 121, 14, 152, 122],
            [6, 75, 47, 34, 76, 48],
            [46, 54, 24, 10, 55, 25],
            [2, 45, 15, 64, 46, 16],
            // 37
            [17, 152, 122, 4, 153, 123],
            [29, 74, 46, 14, 75, 47],
            [49, 54, 24, 10, 55, 25],
            [24, 45, 15, 46, 46, 16],
            // 38
            [4, 152, 122, 18, 153, 123],
            [13, 74, 46, 32, 75, 47],
            [48, 54, 24, 14, 55, 25],
            [42, 45, 15, 32, 46, 16],
            // 39
            [20, 147, 117, 4, 148, 118],
            [40, 75, 47, 7, 76, 48],
            [43, 54, 24, 22, 55, 25],
            [10, 45, 15, 67, 46, 16],
            // 40
            [19, 148, 118, 6, 149, 119],
            [18, 75, 47, 31, 76, 48],
            [34, 54, 24, 34, 55, 25],
            [20, 45, 15, 61, 46, 16]
          ];
          var qrRSBlock = function(totalCount, dataCount) {
            var _this2 = {};
            _this2.totalCount = totalCount;
            _this2.dataCount = dataCount;
            return _this2;
          };
          var _this = {};
          var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {
            switch (errorCorrectionLevel) {
              case QRErrorCorrectionLevel.L:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
              case QRErrorCorrectionLevel.M:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
              case QRErrorCorrectionLevel.Q:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
              case QRErrorCorrectionLevel.H:
                return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
              default:
                return void 0;
            }
          };
          _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {
            var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);
            if (typeof rsBlock == "undefined") {
              throw "bad rs block @ typeNumber:" + typeNumber + "/errorCorrectionLevel:" + errorCorrectionLevel;
            }
            var length = rsBlock.length / 3;
            var list = [];
            for (var i = 0; i < length; i += 1) {
              var count = rsBlock[i * 3 + 0];
              var totalCount = rsBlock[i * 3 + 1];
              var dataCount = rsBlock[i * 3 + 2];
              for (var j = 0; j < count; j += 1) {
                list.push(qrRSBlock(totalCount, dataCount));
              }
            }
            return list;
          };
          return _this;
        })();
        var qrBitBuffer = function() {
          var _buffer = [];
          var _length = 0;
          var _this = {};
          _this.getBuffer = function() {
            return _buffer;
          };
          _this.getAt = function(index) {
            var bufIndex = Math.floor(index / 8);
            return (_buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
          };
          _this.put = function(num, length) {
            for (var i = 0; i < length; i += 1) {
              _this.putBit((num >>> length - i - 1 & 1) == 1);
            }
          };
          _this.getLengthInBits = function() {
            return _length;
          };
          _this.putBit = function(bit) {
            var bufIndex = Math.floor(_length / 8);
            if (_buffer.length <= bufIndex) {
              _buffer.push(0);
            }
            if (bit) {
              _buffer[bufIndex] |= 128 >>> _length % 8;
            }
            _length += 1;
          };
          return _this;
        };
        var qrNumber = function(data) {
          var _mode = QRMode.MODE_NUMBER;
          var _data = data;
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _data.length;
          };
          _this.write = function(buffer) {
            var data2 = _data;
            var i = 0;
            while (i + 2 < data2.length) {
              buffer.put(strToNum(data2.substring(i, i + 3)), 10);
              i += 3;
            }
            if (i < data2.length) {
              if (data2.length - i == 1) {
                buffer.put(strToNum(data2.substring(i, i + 1)), 4);
              } else if (data2.length - i == 2) {
                buffer.put(strToNum(data2.substring(i, i + 2)), 7);
              }
            }
          };
          var strToNum = function(s) {
            var num = 0;
            for (var i = 0; i < s.length; i += 1) {
              num = num * 10 + chatToNum(s.charAt(i));
            }
            return num;
          };
          var chatToNum = function(c) {
            if ("0" <= c && c <= "9") {
              return c.charCodeAt(0) - "0".charCodeAt(0);
            }
            throw "illegal char :" + c;
          };
          return _this;
        };
        var qrAlphaNum = function(data) {
          var _mode = QRMode.MODE_ALPHA_NUM;
          var _data = data;
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _data.length;
          };
          _this.write = function(buffer) {
            var s = _data;
            var i = 0;
            while (i + 1 < s.length) {
              buffer.put(
                getCode(s.charAt(i)) * 45 + getCode(s.charAt(i + 1)),
                11
              );
              i += 2;
            }
            if (i < s.length) {
              buffer.put(getCode(s.charAt(i)), 6);
            }
          };
          var getCode = function(c) {
            if ("0" <= c && c <= "9") {
              return c.charCodeAt(0) - "0".charCodeAt(0);
            } else if ("A" <= c && c <= "Z") {
              return c.charCodeAt(0) - "A".charCodeAt(0) + 10;
            } else {
              switch (c) {
                case " ":
                  return 36;
                case "$":
                  return 37;
                case "%":
                  return 38;
                case "*":
                  return 39;
                case "+":
                  return 40;
                case "-":
                  return 41;
                case ".":
                  return 42;
                case "/":
                  return 43;
                case ":":
                  return 44;
                default:
                  throw "illegal char :" + c;
              }
            }
          };
          return _this;
        };
        var qr8BitByte = function(data) {
          var _mode = QRMode.MODE_8BIT_BYTE;
          var _data = data;
          var _bytes = qrcode2.stringToBytes(data);
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return _bytes.length;
          };
          _this.write = function(buffer) {
            for (var i = 0; i < _bytes.length; i += 1) {
              buffer.put(_bytes[i], 8);
            }
          };
          return _this;
        };
        var qrKanji = function(data) {
          var _mode = QRMode.MODE_KANJI;
          var _data = data;
          var stringToBytes = qrcode2.stringToBytesFuncs["SJIS"];
          if (!stringToBytes) {
            throw "sjis not supported.";
          }
          !(function(c, code) {
            var test = stringToBytes(c);
            if (test.length != 2 || (test[0] << 8 | test[1]) != code) {
              throw "sjis not supported.";
            }
          })("\u53CB", 38726);
          var _bytes = stringToBytes(data);
          var _this = {};
          _this.getMode = function() {
            return _mode;
          };
          _this.getLength = function(buffer) {
            return ~~(_bytes.length / 2);
          };
          _this.write = function(buffer) {
            var data2 = _bytes;
            var i = 0;
            while (i + 1 < data2.length) {
              var c = (255 & data2[i]) << 8 | 255 & data2[i + 1];
              if (33088 <= c && c <= 40956) {
                c -= 33088;
              } else if (57408 <= c && c <= 60351) {
                c -= 49472;
              } else {
                throw "illegal char at " + (i + 1) + "/" + c;
              }
              c = (c >>> 8 & 255) * 192 + (c & 255);
              buffer.put(c, 13);
              i += 2;
            }
            if (i < data2.length) {
              throw "illegal char at " + (i + 1);
            }
          };
          return _this;
        };
        var byteArrayOutputStream = function() {
          var _bytes = [];
          var _this = {};
          _this.writeByte = function(b) {
            _bytes.push(b & 255);
          };
          _this.writeShort = function(i) {
            _this.writeByte(i);
            _this.writeByte(i >>> 8);
          };
          _this.writeBytes = function(b, off, len) {
            off = off || 0;
            len = len || b.length;
            for (var i = 0; i < len; i += 1) {
              _this.writeByte(b[i + off]);
            }
          };
          _this.writeString = function(s) {
            for (var i = 0; i < s.length; i += 1) {
              _this.writeByte(s.charCodeAt(i));
            }
          };
          _this.toByteArray = function() {
            return _bytes;
          };
          _this.toString = function() {
            var s = "";
            s += "[";
            for (var i = 0; i < _bytes.length; i += 1) {
              if (i > 0) {
                s += ",";
              }
              s += _bytes[i];
            }
            s += "]";
            return s;
          };
          return _this;
        };
        var base64EncodeOutputStream = function() {
          var _buffer = 0;
          var _buflen = 0;
          var _length = 0;
          var _base64 = "";
          var _this = {};
          var writeEncoded = function(b) {
            _base64 += String.fromCharCode(encode(b & 63));
          };
          var encode = function(n) {
            if (n < 0) {
            } else if (n < 26) {
              return 65 + n;
            } else if (n < 52) {
              return 97 + (n - 26);
            } else if (n < 62) {
              return 48 + (n - 52);
            } else if (n == 62) {
              return 43;
            } else if (n == 63) {
              return 47;
            }
            throw "n:" + n;
          };
          _this.writeByte = function(n) {
            _buffer = _buffer << 8 | n & 255;
            _buflen += 8;
            _length += 1;
            while (_buflen >= 6) {
              writeEncoded(_buffer >>> _buflen - 6);
              _buflen -= 6;
            }
          };
          _this.flush = function() {
            if (_buflen > 0) {
              writeEncoded(_buffer << 6 - _buflen);
              _buffer = 0;
              _buflen = 0;
            }
            if (_length % 3 != 0) {
              var padlen = 3 - _length % 3;
              for (var i = 0; i < padlen; i += 1) {
                _base64 += "=";
              }
            }
          };
          _this.toString = function() {
            return _base64;
          };
          return _this;
        };
        var base64DecodeInputStream = function(str) {
          var _str = str;
          var _pos = 0;
          var _buffer = 0;
          var _buflen = 0;
          var _this = {};
          _this.read = function() {
            while (_buflen < 8) {
              if (_pos >= _str.length) {
                if (_buflen == 0) {
                  return -1;
                }
                throw "unexpected end of file./" + _buflen;
              }
              var c = _str.charAt(_pos);
              _pos += 1;
              if (c == "=") {
                _buflen = 0;
                return -1;
              } else if (c.match(/^\s$/)) {
                continue;
              }
              _buffer = _buffer << 6 | decode(c.charCodeAt(0));
              _buflen += 6;
            }
            var n = _buffer >>> _buflen - 8 & 255;
            _buflen -= 8;
            return n;
          };
          var decode = function(c) {
            if (65 <= c && c <= 90) {
              return c - 65;
            } else if (97 <= c && c <= 122) {
              return c - 97 + 26;
            } else if (48 <= c && c <= 57) {
              return c - 48 + 52;
            } else if (c == 43) {
              return 62;
            } else if (c == 47) {
              return 63;
            } else {
              throw "c:" + c;
            }
          };
          return _this;
        };
        var gifImage = function(width, height) {
          var _width = width;
          var _height = height;
          var _data = new Array(width * height);
          var _this = {};
          _this.setPixel = function(x, y, pixel) {
            _data[y * _width + x] = pixel;
          };
          _this.write = function(out) {
            out.writeString("GIF87a");
            out.writeShort(_width);
            out.writeShort(_height);
            out.writeByte(128);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(0);
            out.writeByte(255);
            out.writeByte(255);
            out.writeByte(255);
            out.writeString(",");
            out.writeShort(0);
            out.writeShort(0);
            out.writeShort(_width);
            out.writeShort(_height);
            out.writeByte(0);
            var lzwMinCodeSize = 2;
            var raster = getLZWRaster(lzwMinCodeSize);
            out.writeByte(lzwMinCodeSize);
            var offset = 0;
            while (raster.length - offset > 255) {
              out.writeByte(255);
              out.writeBytes(raster, offset, 255);
              offset += 255;
            }
            out.writeByte(raster.length - offset);
            out.writeBytes(raster, offset, raster.length - offset);
            out.writeByte(0);
            out.writeString(";");
          };
          var bitOutputStream = function(out) {
            var _out = out;
            var _bitLength = 0;
            var _bitBuffer = 0;
            var _this2 = {};
            _this2.write = function(data, length) {
              if (data >>> length != 0) {
                throw "length over";
              }
              while (_bitLength + length >= 8) {
                _out.writeByte(255 & (data << _bitLength | _bitBuffer));
                length -= 8 - _bitLength;
                data >>>= 8 - _bitLength;
                _bitBuffer = 0;
                _bitLength = 0;
              }
              _bitBuffer = data << _bitLength | _bitBuffer;
              _bitLength = _bitLength + length;
            };
            _this2.flush = function() {
              if (_bitLength > 0) {
                _out.writeByte(_bitBuffer);
              }
            };
            return _this2;
          };
          var getLZWRaster = function(lzwMinCodeSize) {
            var clearCode = 1 << lzwMinCodeSize;
            var endCode = (1 << lzwMinCodeSize) + 1;
            var bitLength = lzwMinCodeSize + 1;
            var table = lzwTable();
            for (var i = 0; i < clearCode; i += 1) {
              table.add(String.fromCharCode(i));
            }
            table.add(String.fromCharCode(clearCode));
            table.add(String.fromCharCode(endCode));
            var byteOut = byteArrayOutputStream();
            var bitOut = bitOutputStream(byteOut);
            bitOut.write(clearCode, bitLength);
            var dataIndex = 0;
            var s = String.fromCharCode(_data[dataIndex]);
            dataIndex += 1;
            while (dataIndex < _data.length) {
              var c = String.fromCharCode(_data[dataIndex]);
              dataIndex += 1;
              if (table.contains(s + c)) {
                s = s + c;
              } else {
                bitOut.write(table.indexOf(s), bitLength);
                if (table.size() < 4095) {
                  if (table.size() == 1 << bitLength) {
                    bitLength += 1;
                  }
                  table.add(s + c);
                }
                s = c;
              }
            }
            bitOut.write(table.indexOf(s), bitLength);
            bitOut.write(endCode, bitLength);
            bitOut.flush();
            return byteOut.toByteArray();
          };
          var lzwTable = function() {
            var _map = {};
            var _size = 0;
            var _this2 = {};
            _this2.add = function(key2) {
              if (_this2.contains(key2)) {
                throw "dup key:" + key2;
              }
              _map[key2] = _size;
              _size += 1;
            };
            _this2.size = function() {
              return _size;
            };
            _this2.indexOf = function(key2) {
              return _map[key2];
            };
            _this2.contains = function(key2) {
              return typeof _map[key2] != "undefined";
            };
            return _this2;
          };
          return _this;
        };
        var createDataURL = function(width, height, getPixel) {
          var gif = gifImage(width, height);
          for (var y = 0; y < height; y += 1) {
            for (var x = 0; x < width; x += 1) {
              gif.setPixel(x, y, getPixel(x, y));
            }
          }
          var b = byteArrayOutputStream();
          gif.write(b);
          var base64 = base64EncodeOutputStream();
          var bytes = b.toByteArray();
          for (var i = 0; i < bytes.length; i += 1) {
            base64.writeByte(bytes[i]);
          }
          base64.flush();
          return "data:image/gif;base64," + base64;
        };
        return qrcode2;
      })();
      !(function() {
        qrcode.stringToBytesFuncs["UTF-8"] = function(s) {
          function toUTF8Array(str) {
            var utf8 = [];
            for (var i = 0; i < str.length; i++) {
              var charcode = str.charCodeAt(i);
              if (charcode < 128) utf8.push(charcode);
              else if (charcode < 2048) {
                utf8.push(
                  192 | charcode >> 6,
                  128 | charcode & 63
                );
              } else if (charcode < 55296 || charcode >= 57344) {
                utf8.push(
                  224 | charcode >> 12,
                  128 | charcode >> 6 & 63,
                  128 | charcode & 63
                );
              } else {
                i++;
                charcode = 65536 + ((charcode & 1023) << 10 | str.charCodeAt(i) & 1023);
                utf8.push(
                  240 | charcode >> 18,
                  128 | charcode >> 12 & 63,
                  128 | charcode >> 6 & 63,
                  128 | charcode & 63
                );
              }
            }
            return utf8;
          }
          return toUTF8Array(s);
        };
      })();
      (function(factory) {
        if (typeof define === "function" && define.amd) {
          define([], factory);
        } else if (typeof exports === "object") {
          module.exports = factory();
        }
      })(function() {
        return qrcode;
      });
    }
  });

  // ui/vendor/jsqr.cjs
  var require_jsqr = __commonJS({
    "ui/vendor/jsqr.cjs"(exports, module) {
      (function webpackUniversalModuleDefinition(root, factory) {
        if (typeof exports === "object" && typeof module === "object")
          module.exports = factory();
        else if (typeof define === "function" && define.amd)
          define([], factory);
        else if (typeof exports === "object")
          exports["jsQR"] = factory();
        else
          root["jsQR"] = factory();
      })(typeof self !== "undefined" ? self : exports, function() {
        return (
          /******/
          (function(modules) {
            var installedModules = {};
            function __webpack_require__(moduleId) {
              if (installedModules[moduleId]) {
                return installedModules[moduleId].exports;
              }
              var module2 = installedModules[moduleId] = {
                /******/
                i: moduleId,
                /******/
                l: false,
                /******/
                exports: {}
                /******/
              };
              modules[moduleId].call(module2.exports, module2, module2.exports, __webpack_require__);
              module2.l = true;
              return module2.exports;
            }
            __webpack_require__.m = modules;
            __webpack_require__.c = installedModules;
            __webpack_require__.d = function(exports2, name, getter) {
              if (!__webpack_require__.o(exports2, name)) {
                Object.defineProperty(exports2, name, {
                  /******/
                  configurable: false,
                  /******/
                  enumerable: true,
                  /******/
                  get: getter
                  /******/
                });
              }
            };
            __webpack_require__.n = function(module2) {
              var getter = module2 && module2.__esModule ? (
                /******/
                function getDefault() {
                  return module2["default"];
                }
              ) : (
                /******/
                function getModuleExports() {
                  return module2;
                }
              );
              __webpack_require__.d(getter, "a", getter);
              return getter;
            };
            __webpack_require__.o = function(object, property) {
              return Object.prototype.hasOwnProperty.call(object, property);
            };
            __webpack_require__.p = "";
            return __webpack_require__(__webpack_require__.s = 3);
          })([
            /* 0 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var BitMatrix = (
                /** @class */
                (function() {
                  function BitMatrix2(data, width) {
                    this.width = width;
                    this.height = data.length / width;
                    this.data = data;
                  }
                  BitMatrix2.createEmpty = function(width, height) {
                    return new BitMatrix2(new Uint8ClampedArray(width * height), width);
                  };
                  BitMatrix2.prototype.get = function(x, y) {
                    if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
                      return false;
                    }
                    return !!this.data[y * this.width + x];
                  };
                  BitMatrix2.prototype.set = function(x, y, v) {
                    this.data[y * this.width + x] = v ? 1 : 0;
                  };
                  BitMatrix2.prototype.setRegion = function(left, top, width, height, v) {
                    for (var y = top; y < top + height; y++) {
                      for (var x = left; x < left + width; x++) {
                        this.set(x, y, !!v);
                      }
                    }
                  };
                  return BitMatrix2;
                })()
              );
              exports2.BitMatrix = BitMatrix;
            }),
            /* 1 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var GenericGFPoly_1 = __webpack_require__(2);
              function addOrSubtractGF(a, b) {
                return a ^ b;
              }
              exports2.addOrSubtractGF = addOrSubtractGF;
              var GenericGF = (
                /** @class */
                (function() {
                  function GenericGF2(primitive, size, genBase) {
                    this.primitive = primitive;
                    this.size = size;
                    this.generatorBase = genBase;
                    this.expTable = new Array(this.size);
                    this.logTable = new Array(this.size);
                    var x = 1;
                    for (var i = 0; i < this.size; i++) {
                      this.expTable[i] = x;
                      x = x * 2;
                      if (x >= this.size) {
                        x = (x ^ this.primitive) & this.size - 1;
                      }
                    }
                    for (var i = 0; i < this.size - 1; i++) {
                      this.logTable[this.expTable[i]] = i;
                    }
                    this.zero = new GenericGFPoly_1.default(this, Uint8ClampedArray.from([0]));
                    this.one = new GenericGFPoly_1.default(this, Uint8ClampedArray.from([1]));
                  }
                  GenericGF2.prototype.multiply = function(a, b) {
                    if (a === 0 || b === 0) {
                      return 0;
                    }
                    return this.expTable[(this.logTable[a] + this.logTable[b]) % (this.size - 1)];
                  };
                  GenericGF2.prototype.inverse = function(a) {
                    if (a === 0) {
                      throw new Error("Can't invert 0");
                    }
                    return this.expTable[this.size - this.logTable[a] - 1];
                  };
                  GenericGF2.prototype.buildMonomial = function(degree, coefficient) {
                    if (degree < 0) {
                      throw new Error("Invalid monomial degree less than 0");
                    }
                    if (coefficient === 0) {
                      return this.zero;
                    }
                    var coefficients = new Uint8ClampedArray(degree + 1);
                    coefficients[0] = coefficient;
                    return new GenericGFPoly_1.default(this, coefficients);
                  };
                  GenericGF2.prototype.log = function(a) {
                    if (a === 0) {
                      throw new Error("Can't take log(0)");
                    }
                    return this.logTable[a];
                  };
                  GenericGF2.prototype.exp = function(a) {
                    return this.expTable[a];
                  };
                  return GenericGF2;
                })()
              );
              exports2.default = GenericGF;
            }),
            /* 2 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var GenericGF_1 = __webpack_require__(1);
              var GenericGFPoly = (
                /** @class */
                (function() {
                  function GenericGFPoly2(field, coefficients) {
                    if (coefficients.length === 0) {
                      throw new Error("No coefficients.");
                    }
                    this.field = field;
                    var coefficientsLength = coefficients.length;
                    if (coefficientsLength > 1 && coefficients[0] === 0) {
                      var firstNonZero = 1;
                      while (firstNonZero < coefficientsLength && coefficients[firstNonZero] === 0) {
                        firstNonZero++;
                      }
                      if (firstNonZero === coefficientsLength) {
                        this.coefficients = field.zero.coefficients;
                      } else {
                        this.coefficients = new Uint8ClampedArray(coefficientsLength - firstNonZero);
                        for (var i = 0; i < this.coefficients.length; i++) {
                          this.coefficients[i] = coefficients[firstNonZero + i];
                        }
                      }
                    } else {
                      this.coefficients = coefficients;
                    }
                  }
                  GenericGFPoly2.prototype.degree = function() {
                    return this.coefficients.length - 1;
                  };
                  GenericGFPoly2.prototype.isZero = function() {
                    return this.coefficients[0] === 0;
                  };
                  GenericGFPoly2.prototype.getCoefficient = function(degree) {
                    return this.coefficients[this.coefficients.length - 1 - degree];
                  };
                  GenericGFPoly2.prototype.addOrSubtract = function(other) {
                    var _a;
                    if (this.isZero()) {
                      return other;
                    }
                    if (other.isZero()) {
                      return this;
                    }
                    var smallerCoefficients = this.coefficients;
                    var largerCoefficients = other.coefficients;
                    if (smallerCoefficients.length > largerCoefficients.length) {
                      _a = [largerCoefficients, smallerCoefficients], smallerCoefficients = _a[0], largerCoefficients = _a[1];
                    }
                    var sumDiff = new Uint8ClampedArray(largerCoefficients.length);
                    var lengthDiff = largerCoefficients.length - smallerCoefficients.length;
                    for (var i = 0; i < lengthDiff; i++) {
                      sumDiff[i] = largerCoefficients[i];
                    }
                    for (var i = lengthDiff; i < largerCoefficients.length; i++) {
                      sumDiff[i] = GenericGF_1.addOrSubtractGF(smallerCoefficients[i - lengthDiff], largerCoefficients[i]);
                    }
                    return new GenericGFPoly2(this.field, sumDiff);
                  };
                  GenericGFPoly2.prototype.multiply = function(scalar) {
                    if (scalar === 0) {
                      return this.field.zero;
                    }
                    if (scalar === 1) {
                      return this;
                    }
                    var size = this.coefficients.length;
                    var product = new Uint8ClampedArray(size);
                    for (var i = 0; i < size; i++) {
                      product[i] = this.field.multiply(this.coefficients[i], scalar);
                    }
                    return new GenericGFPoly2(this.field, product);
                  };
                  GenericGFPoly2.prototype.multiplyPoly = function(other) {
                    if (this.isZero() || other.isZero()) {
                      return this.field.zero;
                    }
                    var aCoefficients = this.coefficients;
                    var aLength = aCoefficients.length;
                    var bCoefficients = other.coefficients;
                    var bLength = bCoefficients.length;
                    var product = new Uint8ClampedArray(aLength + bLength - 1);
                    for (var i = 0; i < aLength; i++) {
                      var aCoeff = aCoefficients[i];
                      for (var j = 0; j < bLength; j++) {
                        product[i + j] = GenericGF_1.addOrSubtractGF(product[i + j], this.field.multiply(aCoeff, bCoefficients[j]));
                      }
                    }
                    return new GenericGFPoly2(this.field, product);
                  };
                  GenericGFPoly2.prototype.multiplyByMonomial = function(degree, coefficient) {
                    if (degree < 0) {
                      throw new Error("Invalid degree less than 0");
                    }
                    if (coefficient === 0) {
                      return this.field.zero;
                    }
                    var size = this.coefficients.length;
                    var product = new Uint8ClampedArray(size + degree);
                    for (var i = 0; i < size; i++) {
                      product[i] = this.field.multiply(this.coefficients[i], coefficient);
                    }
                    return new GenericGFPoly2(this.field, product);
                  };
                  GenericGFPoly2.prototype.evaluateAt = function(a) {
                    var result = 0;
                    if (a === 0) {
                      return this.getCoefficient(0);
                    }
                    var size = this.coefficients.length;
                    if (a === 1) {
                      this.coefficients.forEach(function(coefficient) {
                        result = GenericGF_1.addOrSubtractGF(result, coefficient);
                      });
                      return result;
                    }
                    result = this.coefficients[0];
                    for (var i = 1; i < size; i++) {
                      result = GenericGF_1.addOrSubtractGF(this.field.multiply(a, result), this.coefficients[i]);
                    }
                    return result;
                  };
                  return GenericGFPoly2;
                })()
              );
              exports2.default = GenericGFPoly;
            }),
            /* 3 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var binarizer_1 = __webpack_require__(4);
              var decoder_1 = __webpack_require__(5);
              var extractor_1 = __webpack_require__(11);
              var locator_1 = __webpack_require__(12);
              function scan(matrix) {
                var locations = locator_1.locate(matrix);
                if (!locations) {
                  return null;
                }
                for (var _i = 0, locations_1 = locations; _i < locations_1.length; _i++) {
                  var location_1 = locations_1[_i];
                  var extracted = extractor_1.extract(matrix, location_1);
                  var decoded = decoder_1.decode(extracted.matrix);
                  if (decoded) {
                    return {
                      binaryData: decoded.bytes,
                      data: decoded.text,
                      chunks: decoded.chunks,
                      version: decoded.version,
                      location: {
                        topRightCorner: extracted.mappingFunction(location_1.dimension, 0),
                        topLeftCorner: extracted.mappingFunction(0, 0),
                        bottomRightCorner: extracted.mappingFunction(location_1.dimension, location_1.dimension),
                        bottomLeftCorner: extracted.mappingFunction(0, location_1.dimension),
                        topRightFinderPattern: location_1.topRight,
                        topLeftFinderPattern: location_1.topLeft,
                        bottomLeftFinderPattern: location_1.bottomLeft,
                        bottomRightAlignmentPattern: location_1.alignmentPattern
                      }
                    };
                  }
                }
                return null;
              }
              var defaultOptions = {
                inversionAttempts: "attemptBoth"
              };
              function jsQR2(data, width, height, providedOptions) {
                if (providedOptions === void 0) {
                  providedOptions = {};
                }
                var options = defaultOptions;
                Object.keys(options || {}).forEach(function(opt) {
                  options[opt] = providedOptions[opt] || options[opt];
                });
                var shouldInvert = options.inversionAttempts === "attemptBoth" || options.inversionAttempts === "invertFirst";
                var tryInvertedFirst = options.inversionAttempts === "onlyInvert" || options.inversionAttempts === "invertFirst";
                var _a = binarizer_1.binarize(data, width, height, shouldInvert), binarized = _a.binarized, inverted = _a.inverted;
                var result = scan(tryInvertedFirst ? inverted : binarized);
                if (!result && (options.inversionAttempts === "attemptBoth" || options.inversionAttempts === "invertFirst")) {
                  result = scan(tryInvertedFirst ? binarized : inverted);
                }
                return result;
              }
              jsQR2.default = jsQR2;
              exports2.default = jsQR2;
            }),
            /* 4 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var BitMatrix_1 = __webpack_require__(0);
              var REGION_SIZE = 8;
              var MIN_DYNAMIC_RANGE = 24;
              function numBetween(value, min, max) {
                return value < min ? min : value > max ? max : value;
              }
              var Matrix = (
                /** @class */
                (function() {
                  function Matrix2(width, height) {
                    this.width = width;
                    this.data = new Uint8ClampedArray(width * height);
                  }
                  Matrix2.prototype.get = function(x, y) {
                    return this.data[y * this.width + x];
                  };
                  Matrix2.prototype.set = function(x, y, value) {
                    this.data[y * this.width + x] = value;
                  };
                  return Matrix2;
                })()
              );
              function binarize(data, width, height, returnInverted) {
                if (data.length !== width * height * 4) {
                  throw new Error("Malformed data passed to binarizer.");
                }
                var greyscalePixels = new Matrix(width, height);
                for (var x = 0; x < width; x++) {
                  for (var y = 0; y < height; y++) {
                    var r = data[(y * width + x) * 4 + 0];
                    var g = data[(y * width + x) * 4 + 1];
                    var b = data[(y * width + x) * 4 + 2];
                    greyscalePixels.set(x, y, 0.2126 * r + 0.7152 * g + 0.0722 * b);
                  }
                }
                var horizontalRegionCount = Math.ceil(width / REGION_SIZE);
                var verticalRegionCount = Math.ceil(height / REGION_SIZE);
                var blackPoints = new Matrix(horizontalRegionCount, verticalRegionCount);
                for (var verticalRegion = 0; verticalRegion < verticalRegionCount; verticalRegion++) {
                  for (var hortizontalRegion = 0; hortizontalRegion < horizontalRegionCount; hortizontalRegion++) {
                    var sum = 0;
                    var min = Infinity;
                    var max = 0;
                    for (var y = 0; y < REGION_SIZE; y++) {
                      for (var x = 0; x < REGION_SIZE; x++) {
                        var pixelLumosity = greyscalePixels.get(hortizontalRegion * REGION_SIZE + x, verticalRegion * REGION_SIZE + y);
                        sum += pixelLumosity;
                        min = Math.min(min, pixelLumosity);
                        max = Math.max(max, pixelLumosity);
                      }
                    }
                    var average = sum / Math.pow(REGION_SIZE, 2);
                    if (max - min <= MIN_DYNAMIC_RANGE) {
                      average = min / 2;
                      if (verticalRegion > 0 && hortizontalRegion > 0) {
                        var averageNeighborBlackPoint = (blackPoints.get(hortizontalRegion, verticalRegion - 1) + 2 * blackPoints.get(hortizontalRegion - 1, verticalRegion) + blackPoints.get(hortizontalRegion - 1, verticalRegion - 1)) / 4;
                        if (min < averageNeighborBlackPoint) {
                          average = averageNeighborBlackPoint;
                        }
                      }
                    }
                    blackPoints.set(hortizontalRegion, verticalRegion, average);
                  }
                }
                var binarized = BitMatrix_1.BitMatrix.createEmpty(width, height);
                var inverted = null;
                if (returnInverted) {
                  inverted = BitMatrix_1.BitMatrix.createEmpty(width, height);
                }
                for (var verticalRegion = 0; verticalRegion < verticalRegionCount; verticalRegion++) {
                  for (var hortizontalRegion = 0; hortizontalRegion < horizontalRegionCount; hortizontalRegion++) {
                    var left = numBetween(hortizontalRegion, 2, horizontalRegionCount - 3);
                    var top_1 = numBetween(verticalRegion, 2, verticalRegionCount - 3);
                    var sum = 0;
                    for (var xRegion = -2; xRegion <= 2; xRegion++) {
                      for (var yRegion = -2; yRegion <= 2; yRegion++) {
                        sum += blackPoints.get(left + xRegion, top_1 + yRegion);
                      }
                    }
                    var threshold = sum / 25;
                    for (var xRegion = 0; xRegion < REGION_SIZE; xRegion++) {
                      for (var yRegion = 0; yRegion < REGION_SIZE; yRegion++) {
                        var x = hortizontalRegion * REGION_SIZE + xRegion;
                        var y = verticalRegion * REGION_SIZE + yRegion;
                        var lum = greyscalePixels.get(x, y);
                        binarized.set(x, y, lum <= threshold);
                        if (returnInverted) {
                          inverted.set(x, y, !(lum <= threshold));
                        }
                      }
                    }
                  }
                }
                if (returnInverted) {
                  return { binarized, inverted };
                }
                return { binarized };
              }
              exports2.binarize = binarize;
            }),
            /* 5 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var BitMatrix_1 = __webpack_require__(0);
              var decodeData_1 = __webpack_require__(6);
              var reedsolomon_1 = __webpack_require__(9);
              var version_1 = __webpack_require__(10);
              function numBitsDiffering(x, y) {
                var z = x ^ y;
                var bitCount = 0;
                while (z) {
                  bitCount++;
                  z &= z - 1;
                }
                return bitCount;
              }
              function pushBit(bit, byte) {
                return byte << 1 | bit;
              }
              var FORMAT_INFO_TABLE = [
                { bits: 21522, formatInfo: { errorCorrectionLevel: 1, dataMask: 0 } },
                { bits: 20773, formatInfo: { errorCorrectionLevel: 1, dataMask: 1 } },
                { bits: 24188, formatInfo: { errorCorrectionLevel: 1, dataMask: 2 } },
                { bits: 23371, formatInfo: { errorCorrectionLevel: 1, dataMask: 3 } },
                { bits: 17913, formatInfo: { errorCorrectionLevel: 1, dataMask: 4 } },
                { bits: 16590, formatInfo: { errorCorrectionLevel: 1, dataMask: 5 } },
                { bits: 20375, formatInfo: { errorCorrectionLevel: 1, dataMask: 6 } },
                { bits: 19104, formatInfo: { errorCorrectionLevel: 1, dataMask: 7 } },
                { bits: 30660, formatInfo: { errorCorrectionLevel: 0, dataMask: 0 } },
                { bits: 29427, formatInfo: { errorCorrectionLevel: 0, dataMask: 1 } },
                { bits: 32170, formatInfo: { errorCorrectionLevel: 0, dataMask: 2 } },
                { bits: 30877, formatInfo: { errorCorrectionLevel: 0, dataMask: 3 } },
                { bits: 26159, formatInfo: { errorCorrectionLevel: 0, dataMask: 4 } },
                { bits: 25368, formatInfo: { errorCorrectionLevel: 0, dataMask: 5 } },
                { bits: 27713, formatInfo: { errorCorrectionLevel: 0, dataMask: 6 } },
                { bits: 26998, formatInfo: { errorCorrectionLevel: 0, dataMask: 7 } },
                { bits: 5769, formatInfo: { errorCorrectionLevel: 3, dataMask: 0 } },
                { bits: 5054, formatInfo: { errorCorrectionLevel: 3, dataMask: 1 } },
                { bits: 7399, formatInfo: { errorCorrectionLevel: 3, dataMask: 2 } },
                { bits: 6608, formatInfo: { errorCorrectionLevel: 3, dataMask: 3 } },
                { bits: 1890, formatInfo: { errorCorrectionLevel: 3, dataMask: 4 } },
                { bits: 597, formatInfo: { errorCorrectionLevel: 3, dataMask: 5 } },
                { bits: 3340, formatInfo: { errorCorrectionLevel: 3, dataMask: 6 } },
                { bits: 2107, formatInfo: { errorCorrectionLevel: 3, dataMask: 7 } },
                { bits: 13663, formatInfo: { errorCorrectionLevel: 2, dataMask: 0 } },
                { bits: 12392, formatInfo: { errorCorrectionLevel: 2, dataMask: 1 } },
                { bits: 16177, formatInfo: { errorCorrectionLevel: 2, dataMask: 2 } },
                { bits: 14854, formatInfo: { errorCorrectionLevel: 2, dataMask: 3 } },
                { bits: 9396, formatInfo: { errorCorrectionLevel: 2, dataMask: 4 } },
                { bits: 8579, formatInfo: { errorCorrectionLevel: 2, dataMask: 5 } },
                { bits: 11994, formatInfo: { errorCorrectionLevel: 2, dataMask: 6 } },
                { bits: 11245, formatInfo: { errorCorrectionLevel: 2, dataMask: 7 } }
              ];
              var DATA_MASKS = [
                function(p) {
                  return (p.y + p.x) % 2 === 0;
                },
                function(p) {
                  return p.y % 2 === 0;
                },
                function(p) {
                  return p.x % 3 === 0;
                },
                function(p) {
                  return (p.y + p.x) % 3 === 0;
                },
                function(p) {
                  return (Math.floor(p.y / 2) + Math.floor(p.x / 3)) % 2 === 0;
                },
                function(p) {
                  return p.x * p.y % 2 + p.x * p.y % 3 === 0;
                },
                function(p) {
                  return (p.y * p.x % 2 + p.y * p.x % 3) % 2 === 0;
                },
                function(p) {
                  return ((p.y + p.x) % 2 + p.y * p.x % 3) % 2 === 0;
                }
              ];
              function buildFunctionPatternMask(version) {
                var dimension = 17 + 4 * version.versionNumber;
                var matrix = BitMatrix_1.BitMatrix.createEmpty(dimension, dimension);
                matrix.setRegion(0, 0, 9, 9, true);
                matrix.setRegion(dimension - 8, 0, 8, 9, true);
                matrix.setRegion(0, dimension - 8, 9, 8, true);
                for (var _i = 0, _a = version.alignmentPatternCenters; _i < _a.length; _i++) {
                  var x = _a[_i];
                  for (var _b = 0, _c = version.alignmentPatternCenters; _b < _c.length; _b++) {
                    var y = _c[_b];
                    if (!(x === 6 && y === 6 || x === 6 && y === dimension - 7 || x === dimension - 7 && y === 6)) {
                      matrix.setRegion(x - 2, y - 2, 5, 5, true);
                    }
                  }
                }
                matrix.setRegion(6, 9, 1, dimension - 17, true);
                matrix.setRegion(9, 6, dimension - 17, 1, true);
                if (version.versionNumber > 6) {
                  matrix.setRegion(dimension - 11, 0, 3, 6, true);
                  matrix.setRegion(0, dimension - 11, 6, 3, true);
                }
                return matrix;
              }
              function readCodewords(matrix, version, formatInfo) {
                var dataMask = DATA_MASKS[formatInfo.dataMask];
                var dimension = matrix.height;
                var functionPatternMask = buildFunctionPatternMask(version);
                var codewords = [];
                var currentByte = 0;
                var bitsRead = 0;
                var readingUp = true;
                for (var columnIndex = dimension - 1; columnIndex > 0; columnIndex -= 2) {
                  if (columnIndex === 6) {
                    columnIndex--;
                  }
                  for (var i = 0; i < dimension; i++) {
                    var y = readingUp ? dimension - 1 - i : i;
                    for (var columnOffset = 0; columnOffset < 2; columnOffset++) {
                      var x = columnIndex - columnOffset;
                      if (!functionPatternMask.get(x, y)) {
                        bitsRead++;
                        var bit = matrix.get(x, y);
                        if (dataMask({ y, x })) {
                          bit = !bit;
                        }
                        currentByte = pushBit(bit, currentByte);
                        if (bitsRead === 8) {
                          codewords.push(currentByte);
                          bitsRead = 0;
                          currentByte = 0;
                        }
                      }
                    }
                  }
                  readingUp = !readingUp;
                }
                return codewords;
              }
              function readVersion(matrix) {
                var dimension = matrix.height;
                var provisionalVersion = Math.floor((dimension - 17) / 4);
                if (provisionalVersion <= 6) {
                  return version_1.VERSIONS[provisionalVersion - 1];
                }
                var topRightVersionBits = 0;
                for (var y = 5; y >= 0; y--) {
                  for (var x = dimension - 9; x >= dimension - 11; x--) {
                    topRightVersionBits = pushBit(matrix.get(x, y), topRightVersionBits);
                  }
                }
                var bottomLeftVersionBits = 0;
                for (var x = 5; x >= 0; x--) {
                  for (var y = dimension - 9; y >= dimension - 11; y--) {
                    bottomLeftVersionBits = pushBit(matrix.get(x, y), bottomLeftVersionBits);
                  }
                }
                var bestDifference = Infinity;
                var bestVersion;
                for (var _i = 0, VERSIONS_1 = version_1.VERSIONS; _i < VERSIONS_1.length; _i++) {
                  var version = VERSIONS_1[_i];
                  if (version.infoBits === topRightVersionBits || version.infoBits === bottomLeftVersionBits) {
                    return version;
                  }
                  var difference = numBitsDiffering(topRightVersionBits, version.infoBits);
                  if (difference < bestDifference) {
                    bestVersion = version;
                    bestDifference = difference;
                  }
                  difference = numBitsDiffering(bottomLeftVersionBits, version.infoBits);
                  if (difference < bestDifference) {
                    bestVersion = version;
                    bestDifference = difference;
                  }
                }
                if (bestDifference <= 3) {
                  return bestVersion;
                }
              }
              function readFormatInformation(matrix) {
                var topLeftFormatInfoBits = 0;
                for (var x = 0; x <= 8; x++) {
                  if (x !== 6) {
                    topLeftFormatInfoBits = pushBit(matrix.get(x, 8), topLeftFormatInfoBits);
                  }
                }
                for (var y = 7; y >= 0; y--) {
                  if (y !== 6) {
                    topLeftFormatInfoBits = pushBit(matrix.get(8, y), topLeftFormatInfoBits);
                  }
                }
                var dimension = matrix.height;
                var topRightBottomRightFormatInfoBits = 0;
                for (var y = dimension - 1; y >= dimension - 7; y--) {
                  topRightBottomRightFormatInfoBits = pushBit(matrix.get(8, y), topRightBottomRightFormatInfoBits);
                }
                for (var x = dimension - 8; x < dimension; x++) {
                  topRightBottomRightFormatInfoBits = pushBit(matrix.get(x, 8), topRightBottomRightFormatInfoBits);
                }
                var bestDifference = Infinity;
                var bestFormatInfo = null;
                for (var _i = 0, FORMAT_INFO_TABLE_1 = FORMAT_INFO_TABLE; _i < FORMAT_INFO_TABLE_1.length; _i++) {
                  var _a = FORMAT_INFO_TABLE_1[_i], bits = _a.bits, formatInfo = _a.formatInfo;
                  if (bits === topLeftFormatInfoBits || bits === topRightBottomRightFormatInfoBits) {
                    return formatInfo;
                  }
                  var difference = numBitsDiffering(topLeftFormatInfoBits, bits);
                  if (difference < bestDifference) {
                    bestFormatInfo = formatInfo;
                    bestDifference = difference;
                  }
                  if (topLeftFormatInfoBits !== topRightBottomRightFormatInfoBits) {
                    difference = numBitsDiffering(topRightBottomRightFormatInfoBits, bits);
                    if (difference < bestDifference) {
                      bestFormatInfo = formatInfo;
                      bestDifference = difference;
                    }
                  }
                }
                if (bestDifference <= 3) {
                  return bestFormatInfo;
                }
                return null;
              }
              function getDataBlocks(codewords, version, ecLevel) {
                var ecInfo = version.errorCorrectionLevels[ecLevel];
                var dataBlocks = [];
                var totalCodewords = 0;
                ecInfo.ecBlocks.forEach(function(block) {
                  for (var i2 = 0; i2 < block.numBlocks; i2++) {
                    dataBlocks.push({ numDataCodewords: block.dataCodewordsPerBlock, codewords: [] });
                    totalCodewords += block.dataCodewordsPerBlock + ecInfo.ecCodewordsPerBlock;
                  }
                });
                if (codewords.length < totalCodewords) {
                  return null;
                }
                codewords = codewords.slice(0, totalCodewords);
                var shortBlockSize = ecInfo.ecBlocks[0].dataCodewordsPerBlock;
                for (var i = 0; i < shortBlockSize; i++) {
                  for (var _i = 0, dataBlocks_1 = dataBlocks; _i < dataBlocks_1.length; _i++) {
                    var dataBlock = dataBlocks_1[_i];
                    dataBlock.codewords.push(codewords.shift());
                  }
                }
                if (ecInfo.ecBlocks.length > 1) {
                  var smallBlockCount = ecInfo.ecBlocks[0].numBlocks;
                  var largeBlockCount = ecInfo.ecBlocks[1].numBlocks;
                  for (var i = 0; i < largeBlockCount; i++) {
                    dataBlocks[smallBlockCount + i].codewords.push(codewords.shift());
                  }
                }
                while (codewords.length > 0) {
                  for (var _a = 0, dataBlocks_2 = dataBlocks; _a < dataBlocks_2.length; _a++) {
                    var dataBlock = dataBlocks_2[_a];
                    dataBlock.codewords.push(codewords.shift());
                  }
                }
                return dataBlocks;
              }
              function decodeMatrix(matrix) {
                var version = readVersion(matrix);
                if (!version) {
                  return null;
                }
                var formatInfo = readFormatInformation(matrix);
                if (!formatInfo) {
                  return null;
                }
                var codewords = readCodewords(matrix, version, formatInfo);
                var dataBlocks = getDataBlocks(codewords, version, formatInfo.errorCorrectionLevel);
                if (!dataBlocks) {
                  return null;
                }
                var totalBytes = dataBlocks.reduce(function(a, b) {
                  return a + b.numDataCodewords;
                }, 0);
                var resultBytes = new Uint8ClampedArray(totalBytes);
                var resultIndex = 0;
                for (var _i = 0, dataBlocks_3 = dataBlocks; _i < dataBlocks_3.length; _i++) {
                  var dataBlock = dataBlocks_3[_i];
                  var correctedBytes = reedsolomon_1.decode(dataBlock.codewords, dataBlock.codewords.length - dataBlock.numDataCodewords);
                  if (!correctedBytes) {
                    return null;
                  }
                  for (var i = 0; i < dataBlock.numDataCodewords; i++) {
                    resultBytes[resultIndex++] = correctedBytes[i];
                  }
                }
                try {
                  return decodeData_1.decode(resultBytes, version.versionNumber);
                } catch (_a) {
                  return null;
                }
              }
              function decode(matrix) {
                if (matrix == null) {
                  return null;
                }
                var result = decodeMatrix(matrix);
                if (result) {
                  return result;
                }
                for (var x = 0; x < matrix.width; x++) {
                  for (var y = x + 1; y < matrix.height; y++) {
                    if (matrix.get(x, y) !== matrix.get(y, x)) {
                      matrix.set(x, y, !matrix.get(x, y));
                      matrix.set(y, x, !matrix.get(y, x));
                    }
                  }
                }
                return decodeMatrix(matrix);
              }
              exports2.decode = decode;
            }),
            /* 6 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var BitStream_1 = __webpack_require__(7);
              var shiftJISTable_1 = __webpack_require__(8);
              var Mode;
              (function(Mode2) {
                Mode2["Numeric"] = "numeric";
                Mode2["Alphanumeric"] = "alphanumeric";
                Mode2["Byte"] = "byte";
                Mode2["Kanji"] = "kanji";
                Mode2["ECI"] = "eci";
              })(Mode = exports2.Mode || (exports2.Mode = {}));
              var ModeByte;
              (function(ModeByte2) {
                ModeByte2[ModeByte2["Terminator"] = 0] = "Terminator";
                ModeByte2[ModeByte2["Numeric"] = 1] = "Numeric";
                ModeByte2[ModeByte2["Alphanumeric"] = 2] = "Alphanumeric";
                ModeByte2[ModeByte2["Byte"] = 4] = "Byte";
                ModeByte2[ModeByte2["Kanji"] = 8] = "Kanji";
                ModeByte2[ModeByte2["ECI"] = 7] = "ECI";
              })(ModeByte || (ModeByte = {}));
              function decodeNumeric(stream2, size) {
                var bytes = [];
                var text = "";
                var characterCountSize = [10, 12, 14][size];
                var length = stream2.readBits(characterCountSize);
                while (length >= 3) {
                  var num = stream2.readBits(10);
                  if (num >= 1e3) {
                    throw new Error("Invalid numeric value above 999");
                  }
                  var a = Math.floor(num / 100);
                  var b = Math.floor(num / 10) % 10;
                  var c = num % 10;
                  bytes.push(48 + a, 48 + b, 48 + c);
                  text += a.toString() + b.toString() + c.toString();
                  length -= 3;
                }
                if (length === 2) {
                  var num = stream2.readBits(7);
                  if (num >= 100) {
                    throw new Error("Invalid numeric value above 99");
                  }
                  var a = Math.floor(num / 10);
                  var b = num % 10;
                  bytes.push(48 + a, 48 + b);
                  text += a.toString() + b.toString();
                } else if (length === 1) {
                  var num = stream2.readBits(4);
                  if (num >= 10) {
                    throw new Error("Invalid numeric value above 9");
                  }
                  bytes.push(48 + num);
                  text += num.toString();
                }
                return { bytes, text };
              }
              var AlphanumericCharacterCodes = [
                "0",
                "1",
                "2",
                "3",
                "4",
                "5",
                "6",
                "7",
                "8",
                "9",
                "A",
                "B",
                "C",
                "D",
                "E",
                "F",
                "G",
                "H",
                "I",
                "J",
                "K",
                "L",
                "M",
                "N",
                "O",
                "P",
                "Q",
                "R",
                "S",
                "T",
                "U",
                "V",
                "W",
                "X",
                "Y",
                "Z",
                " ",
                "$",
                "%",
                "*",
                "+",
                "-",
                ".",
                "/",
                ":"
              ];
              function decodeAlphanumeric(stream2, size) {
                var bytes = [];
                var text = "";
                var characterCountSize = [9, 11, 13][size];
                var length = stream2.readBits(characterCountSize);
                while (length >= 2) {
                  var v = stream2.readBits(11);
                  var a = Math.floor(v / 45);
                  var b = v % 45;
                  bytes.push(AlphanumericCharacterCodes[a].charCodeAt(0), AlphanumericCharacterCodes[b].charCodeAt(0));
                  text += AlphanumericCharacterCodes[a] + AlphanumericCharacterCodes[b];
                  length -= 2;
                }
                if (length === 1) {
                  var a = stream2.readBits(6);
                  bytes.push(AlphanumericCharacterCodes[a].charCodeAt(0));
                  text += AlphanumericCharacterCodes[a];
                }
                return { bytes, text };
              }
              function decodeByte(stream2, size) {
                var bytes = [];
                var text = "";
                var characterCountSize = [8, 16, 16][size];
                var length = stream2.readBits(characterCountSize);
                for (var i = 0; i < length; i++) {
                  var b = stream2.readBits(8);
                  bytes.push(b);
                }
                try {
                  text += decodeURIComponent(bytes.map(function(b2) {
                    return "%" + ("0" + b2.toString(16)).substr(-2);
                  }).join(""));
                } catch (_a) {
                }
                return { bytes, text };
              }
              function decodeKanji(stream2, size) {
                var bytes = [];
                var text = "";
                var characterCountSize = [8, 10, 12][size];
                var length = stream2.readBits(characterCountSize);
                for (var i = 0; i < length; i++) {
                  var k = stream2.readBits(13);
                  var c = Math.floor(k / 192) << 8 | k % 192;
                  if (c < 7936) {
                    c += 33088;
                  } else {
                    c += 49472;
                  }
                  bytes.push(c >> 8, c & 255);
                  text += String.fromCharCode(shiftJISTable_1.shiftJISTable[c]);
                }
                return { bytes, text };
              }
              function decode(data, version) {
                var _a, _b, _c, _d;
                var stream2 = new BitStream_1.BitStream(data);
                var size = version <= 9 ? 0 : version <= 26 ? 1 : 2;
                var result = {
                  text: "",
                  bytes: [],
                  chunks: [],
                  version
                };
                while (stream2.available() >= 4) {
                  var mode = stream2.readBits(4);
                  if (mode === ModeByte.Terminator) {
                    return result;
                  } else if (mode === ModeByte.ECI) {
                    if (stream2.readBits(1) === 0) {
                      result.chunks.push({
                        type: Mode.ECI,
                        assignmentNumber: stream2.readBits(7)
                      });
                    } else if (stream2.readBits(1) === 0) {
                      result.chunks.push({
                        type: Mode.ECI,
                        assignmentNumber: stream2.readBits(14)
                      });
                    } else if (stream2.readBits(1) === 0) {
                      result.chunks.push({
                        type: Mode.ECI,
                        assignmentNumber: stream2.readBits(21)
                      });
                    } else {
                      result.chunks.push({
                        type: Mode.ECI,
                        assignmentNumber: -1
                      });
                    }
                  } else if (mode === ModeByte.Numeric) {
                    var numericResult = decodeNumeric(stream2, size);
                    result.text += numericResult.text;
                    (_a = result.bytes).push.apply(_a, numericResult.bytes);
                    result.chunks.push({
                      type: Mode.Numeric,
                      text: numericResult.text
                    });
                  } else if (mode === ModeByte.Alphanumeric) {
                    var alphanumericResult = decodeAlphanumeric(stream2, size);
                    result.text += alphanumericResult.text;
                    (_b = result.bytes).push.apply(_b, alphanumericResult.bytes);
                    result.chunks.push({
                      type: Mode.Alphanumeric,
                      text: alphanumericResult.text
                    });
                  } else if (mode === ModeByte.Byte) {
                    var byteResult = decodeByte(stream2, size);
                    result.text += byteResult.text;
                    (_c = result.bytes).push.apply(_c, byteResult.bytes);
                    result.chunks.push({
                      type: Mode.Byte,
                      bytes: byteResult.bytes,
                      text: byteResult.text
                    });
                  } else if (mode === ModeByte.Kanji) {
                    var kanjiResult = decodeKanji(stream2, size);
                    result.text += kanjiResult.text;
                    (_d = result.bytes).push.apply(_d, kanjiResult.bytes);
                    result.chunks.push({
                      type: Mode.Kanji,
                      bytes: kanjiResult.bytes,
                      text: kanjiResult.text
                    });
                  }
                }
                if (stream2.available() === 0 || stream2.readBits(stream2.available()) === 0) {
                  return result;
                }
              }
              exports2.decode = decode;
            }),
            /* 7 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var BitStream = (
                /** @class */
                (function() {
                  function BitStream2(bytes) {
                    this.byteOffset = 0;
                    this.bitOffset = 0;
                    this.bytes = bytes;
                  }
                  BitStream2.prototype.readBits = function(numBits) {
                    if (numBits < 1 || numBits > 32 || numBits > this.available()) {
                      throw new Error("Cannot read " + numBits.toString() + " bits");
                    }
                    var result = 0;
                    if (this.bitOffset > 0) {
                      var bitsLeft = 8 - this.bitOffset;
                      var toRead = numBits < bitsLeft ? numBits : bitsLeft;
                      var bitsToNotRead = bitsLeft - toRead;
                      var mask = 255 >> 8 - toRead << bitsToNotRead;
                      result = (this.bytes[this.byteOffset] & mask) >> bitsToNotRead;
                      numBits -= toRead;
                      this.bitOffset += toRead;
                      if (this.bitOffset === 8) {
                        this.bitOffset = 0;
                        this.byteOffset++;
                      }
                    }
                    if (numBits > 0) {
                      while (numBits >= 8) {
                        result = result << 8 | this.bytes[this.byteOffset] & 255;
                        this.byteOffset++;
                        numBits -= 8;
                      }
                      if (numBits > 0) {
                        var bitsToNotRead = 8 - numBits;
                        var mask = 255 >> bitsToNotRead << bitsToNotRead;
                        result = result << numBits | (this.bytes[this.byteOffset] & mask) >> bitsToNotRead;
                        this.bitOffset += numBits;
                      }
                    }
                    return result;
                  };
                  BitStream2.prototype.available = function() {
                    return 8 * (this.bytes.length - this.byteOffset) - this.bitOffset;
                  };
                  return BitStream2;
                })()
              );
              exports2.BitStream = BitStream;
            }),
            /* 8 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              exports2.shiftJISTable = {
                32: 32,
                33: 33,
                34: 34,
                35: 35,
                36: 36,
                37: 37,
                38: 38,
                39: 39,
                40: 40,
                41: 41,
                42: 42,
                43: 43,
                44: 44,
                45: 45,
                46: 46,
                47: 47,
                48: 48,
                49: 49,
                50: 50,
                51: 51,
                52: 52,
                53: 53,
                54: 54,
                55: 55,
                56: 56,
                57: 57,
                58: 58,
                59: 59,
                60: 60,
                61: 61,
                62: 62,
                63: 63,
                64: 64,
                65: 65,
                66: 66,
                67: 67,
                68: 68,
                69: 69,
                70: 70,
                71: 71,
                72: 72,
                73: 73,
                74: 74,
                75: 75,
                76: 76,
                77: 77,
                78: 78,
                79: 79,
                80: 80,
                81: 81,
                82: 82,
                83: 83,
                84: 84,
                85: 85,
                86: 86,
                87: 87,
                88: 88,
                89: 89,
                90: 90,
                91: 91,
                92: 165,
                93: 93,
                94: 94,
                95: 95,
                96: 96,
                97: 97,
                98: 98,
                99: 99,
                100: 100,
                101: 101,
                102: 102,
                103: 103,
                104: 104,
                105: 105,
                106: 106,
                107: 107,
                108: 108,
                109: 109,
                110: 110,
                111: 111,
                112: 112,
                113: 113,
                114: 114,
                115: 115,
                116: 116,
                117: 117,
                118: 118,
                119: 119,
                120: 120,
                121: 121,
                122: 122,
                123: 123,
                124: 124,
                125: 125,
                126: 8254,
                33088: 12288,
                33089: 12289,
                33090: 12290,
                33091: 65292,
                33092: 65294,
                33093: 12539,
                33094: 65306,
                33095: 65307,
                33096: 65311,
                33097: 65281,
                33098: 12443,
                33099: 12444,
                33100: 180,
                33101: 65344,
                33102: 168,
                33103: 65342,
                33104: 65507,
                33105: 65343,
                33106: 12541,
                33107: 12542,
                33108: 12445,
                33109: 12446,
                33110: 12291,
                33111: 20189,
                33112: 12293,
                33113: 12294,
                33114: 12295,
                33115: 12540,
                33116: 8213,
                33117: 8208,
                33118: 65295,
                33119: 92,
                33120: 12316,
                33121: 8214,
                33122: 65372,
                33123: 8230,
                33124: 8229,
                33125: 8216,
                33126: 8217,
                33127: 8220,
                33128: 8221,
                33129: 65288,
                33130: 65289,
                33131: 12308,
                33132: 12309,
                33133: 65339,
                33134: 65341,
                33135: 65371,
                33136: 65373,
                33137: 12296,
                33138: 12297,
                33139: 12298,
                33140: 12299,
                33141: 12300,
                33142: 12301,
                33143: 12302,
                33144: 12303,
                33145: 12304,
                33146: 12305,
                33147: 65291,
                33148: 8722,
                33149: 177,
                33150: 215,
                33152: 247,
                33153: 65309,
                33154: 8800,
                33155: 65308,
                33156: 65310,
                33157: 8806,
                33158: 8807,
                33159: 8734,
                33160: 8756,
                33161: 9794,
                33162: 9792,
                33163: 176,
                33164: 8242,
                33165: 8243,
                33166: 8451,
                33167: 65509,
                33168: 65284,
                33169: 162,
                33170: 163,
                33171: 65285,
                33172: 65283,
                33173: 65286,
                33174: 65290,
                33175: 65312,
                33176: 167,
                33177: 9734,
                33178: 9733,
                33179: 9675,
                33180: 9679,
                33181: 9678,
                33182: 9671,
                33183: 9670,
                33184: 9633,
                33185: 9632,
                33186: 9651,
                33187: 9650,
                33188: 9661,
                33189: 9660,
                33190: 8251,
                33191: 12306,
                33192: 8594,
                33193: 8592,
                33194: 8593,
                33195: 8595,
                33196: 12307,
                33208: 8712,
                33209: 8715,
                33210: 8838,
                33211: 8839,
                33212: 8834,
                33213: 8835,
                33214: 8746,
                33215: 8745,
                33224: 8743,
                33225: 8744,
                33226: 172,
                33227: 8658,
                33228: 8660,
                33229: 8704,
                33230: 8707,
                33242: 8736,
                33243: 8869,
                33244: 8978,
                33245: 8706,
                33246: 8711,
                33247: 8801,
                33248: 8786,
                33249: 8810,
                33250: 8811,
                33251: 8730,
                33252: 8765,
                33253: 8733,
                33254: 8757,
                33255: 8747,
                33256: 8748,
                33264: 8491,
                33265: 8240,
                33266: 9839,
                33267: 9837,
                33268: 9834,
                33269: 8224,
                33270: 8225,
                33271: 182,
                33276: 9711,
                33359: 65296,
                33360: 65297,
                33361: 65298,
                33362: 65299,
                33363: 65300,
                33364: 65301,
                33365: 65302,
                33366: 65303,
                33367: 65304,
                33368: 65305,
                33376: 65313,
                33377: 65314,
                33378: 65315,
                33379: 65316,
                33380: 65317,
                33381: 65318,
                33382: 65319,
                33383: 65320,
                33384: 65321,
                33385: 65322,
                33386: 65323,
                33387: 65324,
                33388: 65325,
                33389: 65326,
                33390: 65327,
                33391: 65328,
                33392: 65329,
                33393: 65330,
                33394: 65331,
                33395: 65332,
                33396: 65333,
                33397: 65334,
                33398: 65335,
                33399: 65336,
                33400: 65337,
                33401: 65338,
                33409: 65345,
                33410: 65346,
                33411: 65347,
                33412: 65348,
                33413: 65349,
                33414: 65350,
                33415: 65351,
                33416: 65352,
                33417: 65353,
                33418: 65354,
                33419: 65355,
                33420: 65356,
                33421: 65357,
                33422: 65358,
                33423: 65359,
                33424: 65360,
                33425: 65361,
                33426: 65362,
                33427: 65363,
                33428: 65364,
                33429: 65365,
                33430: 65366,
                33431: 65367,
                33432: 65368,
                33433: 65369,
                33434: 65370,
                33439: 12353,
                33440: 12354,
                33441: 12355,
                33442: 12356,
                33443: 12357,
                33444: 12358,
                33445: 12359,
                33446: 12360,
                33447: 12361,
                33448: 12362,
                33449: 12363,
                33450: 12364,
                33451: 12365,
                33452: 12366,
                33453: 12367,
                33454: 12368,
                33455: 12369,
                33456: 12370,
                33457: 12371,
                33458: 12372,
                33459: 12373,
                33460: 12374,
                33461: 12375,
                33462: 12376,
                33463: 12377,
                33464: 12378,
                33465: 12379,
                33466: 12380,
                33467: 12381,
                33468: 12382,
                33469: 12383,
                33470: 12384,
                33471: 12385,
                33472: 12386,
                33473: 12387,
                33474: 12388,
                33475: 12389,
                33476: 12390,
                33477: 12391,
                33478: 12392,
                33479: 12393,
                33480: 12394,
                33481: 12395,
                33482: 12396,
                33483: 12397,
                33484: 12398,
                33485: 12399,
                33486: 12400,
                33487: 12401,
                33488: 12402,
                33489: 12403,
                33490: 12404,
                33491: 12405,
                33492: 12406,
                33493: 12407,
                33494: 12408,
                33495: 12409,
                33496: 12410,
                33497: 12411,
                33498: 12412,
                33499: 12413,
                33500: 12414,
                33501: 12415,
                33502: 12416,
                33503: 12417,
                33504: 12418,
                33505: 12419,
                33506: 12420,
                33507: 12421,
                33508: 12422,
                33509: 12423,
                33510: 12424,
                33511: 12425,
                33512: 12426,
                33513: 12427,
                33514: 12428,
                33515: 12429,
                33516: 12430,
                33517: 12431,
                33518: 12432,
                33519: 12433,
                33520: 12434,
                33521: 12435,
                33600: 12449,
                33601: 12450,
                33602: 12451,
                33603: 12452,
                33604: 12453,
                33605: 12454,
                33606: 12455,
                33607: 12456,
                33608: 12457,
                33609: 12458,
                33610: 12459,
                33611: 12460,
                33612: 12461,
                33613: 12462,
                33614: 12463,
                33615: 12464,
                33616: 12465,
                33617: 12466,
                33618: 12467,
                33619: 12468,
                33620: 12469,
                33621: 12470,
                33622: 12471,
                33623: 12472,
                33624: 12473,
                33625: 12474,
                33626: 12475,
                33627: 12476,
                33628: 12477,
                33629: 12478,
                33630: 12479,
                33631: 12480,
                33632: 12481,
                33633: 12482,
                33634: 12483,
                33635: 12484,
                33636: 12485,
                33637: 12486,
                33638: 12487,
                33639: 12488,
                33640: 12489,
                33641: 12490,
                33642: 12491,
                33643: 12492,
                33644: 12493,
                33645: 12494,
                33646: 12495,
                33647: 12496,
                33648: 12497,
                33649: 12498,
                33650: 12499,
                33651: 12500,
                33652: 12501,
                33653: 12502,
                33654: 12503,
                33655: 12504,
                33656: 12505,
                33657: 12506,
                33658: 12507,
                33659: 12508,
                33660: 12509,
                33661: 12510,
                33662: 12511,
                33664: 12512,
                33665: 12513,
                33666: 12514,
                33667: 12515,
                33668: 12516,
                33669: 12517,
                33670: 12518,
                33671: 12519,
                33672: 12520,
                33673: 12521,
                33674: 12522,
                33675: 12523,
                33676: 12524,
                33677: 12525,
                33678: 12526,
                33679: 12527,
                33680: 12528,
                33681: 12529,
                33682: 12530,
                33683: 12531,
                33684: 12532,
                33685: 12533,
                33686: 12534,
                33695: 913,
                33696: 914,
                33697: 915,
                33698: 916,
                33699: 917,
                33700: 918,
                33701: 919,
                33702: 920,
                33703: 921,
                33704: 922,
                33705: 923,
                33706: 924,
                33707: 925,
                33708: 926,
                33709: 927,
                33710: 928,
                33711: 929,
                33712: 931,
                33713: 932,
                33714: 933,
                33715: 934,
                33716: 935,
                33717: 936,
                33718: 937,
                33727: 945,
                33728: 946,
                33729: 947,
                33730: 948,
                33731: 949,
                33732: 950,
                33733: 951,
                33734: 952,
                33735: 953,
                33736: 954,
                33737: 955,
                33738: 956,
                33739: 957,
                33740: 958,
                33741: 959,
                33742: 960,
                33743: 961,
                33744: 963,
                33745: 964,
                33746: 965,
                33747: 966,
                33748: 967,
                33749: 968,
                33750: 969,
                33856: 1040,
                33857: 1041,
                33858: 1042,
                33859: 1043,
                33860: 1044,
                33861: 1045,
                33862: 1025,
                33863: 1046,
                33864: 1047,
                33865: 1048,
                33866: 1049,
                33867: 1050,
                33868: 1051,
                33869: 1052,
                33870: 1053,
                33871: 1054,
                33872: 1055,
                33873: 1056,
                33874: 1057,
                33875: 1058,
                33876: 1059,
                33877: 1060,
                33878: 1061,
                33879: 1062,
                33880: 1063,
                33881: 1064,
                33882: 1065,
                33883: 1066,
                33884: 1067,
                33885: 1068,
                33886: 1069,
                33887: 1070,
                33888: 1071,
                33904: 1072,
                33905: 1073,
                33906: 1074,
                33907: 1075,
                33908: 1076,
                33909: 1077,
                33910: 1105,
                33911: 1078,
                33912: 1079,
                33913: 1080,
                33914: 1081,
                33915: 1082,
                33916: 1083,
                33917: 1084,
                33918: 1085,
                33920: 1086,
                33921: 1087,
                33922: 1088,
                33923: 1089,
                33924: 1090,
                33925: 1091,
                33926: 1092,
                33927: 1093,
                33928: 1094,
                33929: 1095,
                33930: 1096,
                33931: 1097,
                33932: 1098,
                33933: 1099,
                33934: 1100,
                33935: 1101,
                33936: 1102,
                33937: 1103,
                33951: 9472,
                33952: 9474,
                33953: 9484,
                33954: 9488,
                33955: 9496,
                33956: 9492,
                33957: 9500,
                33958: 9516,
                33959: 9508,
                33960: 9524,
                33961: 9532,
                33962: 9473,
                33963: 9475,
                33964: 9487,
                33965: 9491,
                33966: 9499,
                33967: 9495,
                33968: 9507,
                33969: 9523,
                33970: 9515,
                33971: 9531,
                33972: 9547,
                33973: 9504,
                33974: 9519,
                33975: 9512,
                33976: 9527,
                33977: 9535,
                33978: 9501,
                33979: 9520,
                33980: 9509,
                33981: 9528,
                33982: 9538,
                34975: 20124,
                34976: 21782,
                34977: 23043,
                34978: 38463,
                34979: 21696,
                34980: 24859,
                34981: 25384,
                34982: 23030,
                34983: 36898,
                34984: 33909,
                34985: 33564,
                34986: 31312,
                34987: 24746,
                34988: 25569,
                34989: 28197,
                34990: 26093,
                34991: 33894,
                34992: 33446,
                34993: 39925,
                34994: 26771,
                34995: 22311,
                34996: 26017,
                34997: 25201,
                34998: 23451,
                34999: 22992,
                35e3: 34427,
                35001: 39156,
                35002: 32098,
                35003: 32190,
                35004: 39822,
                35005: 25110,
                35006: 31903,
                35007: 34999,
                35008: 23433,
                35009: 24245,
                35010: 25353,
                35011: 26263,
                35012: 26696,
                35013: 38343,
                35014: 38797,
                35015: 26447,
                35016: 20197,
                35017: 20234,
                35018: 20301,
                35019: 20381,
                35020: 20553,
                35021: 22258,
                35022: 22839,
                35023: 22996,
                35024: 23041,
                35025: 23561,
                35026: 24799,
                35027: 24847,
                35028: 24944,
                35029: 26131,
                35030: 26885,
                35031: 28858,
                35032: 30031,
                35033: 30064,
                35034: 31227,
                35035: 32173,
                35036: 32239,
                35037: 32963,
                35038: 33806,
                35039: 34915,
                35040: 35586,
                35041: 36949,
                35042: 36986,
                35043: 21307,
                35044: 20117,
                35045: 20133,
                35046: 22495,
                35047: 32946,
                35048: 37057,
                35049: 30959,
                35050: 19968,
                35051: 22769,
                35052: 28322,
                35053: 36920,
                35054: 31282,
                35055: 33576,
                35056: 33419,
                35057: 39983,
                35058: 20801,
                35059: 21360,
                35060: 21693,
                35061: 21729,
                35062: 22240,
                35063: 23035,
                35064: 24341,
                35065: 39154,
                35066: 28139,
                35067: 32996,
                35068: 34093,
                35136: 38498,
                35137: 38512,
                35138: 38560,
                35139: 38907,
                35140: 21515,
                35141: 21491,
                35142: 23431,
                35143: 28879,
                35144: 32701,
                35145: 36802,
                35146: 38632,
                35147: 21359,
                35148: 40284,
                35149: 31418,
                35150: 19985,
                35151: 30867,
                35152: 33276,
                35153: 28198,
                35154: 22040,
                35155: 21764,
                35156: 27421,
                35157: 34074,
                35158: 39995,
                35159: 23013,
                35160: 21417,
                35161: 28006,
                35162: 29916,
                35163: 38287,
                35164: 22082,
                35165: 20113,
                35166: 36939,
                35167: 38642,
                35168: 33615,
                35169: 39180,
                35170: 21473,
                35171: 21942,
                35172: 23344,
                35173: 24433,
                35174: 26144,
                35175: 26355,
                35176: 26628,
                35177: 27704,
                35178: 27891,
                35179: 27945,
                35180: 29787,
                35181: 30408,
                35182: 31310,
                35183: 38964,
                35184: 33521,
                35185: 34907,
                35186: 35424,
                35187: 37613,
                35188: 28082,
                35189: 30123,
                35190: 30410,
                35191: 39365,
                35192: 24742,
                35193: 35585,
                35194: 36234,
                35195: 38322,
                35196: 27022,
                35197: 21421,
                35198: 20870,
                35200: 22290,
                35201: 22576,
                35202: 22852,
                35203: 23476,
                35204: 24310,
                35205: 24616,
                35206: 25513,
                35207: 25588,
                35208: 27839,
                35209: 28436,
                35210: 28814,
                35211: 28948,
                35212: 29017,
                35213: 29141,
                35214: 29503,
                35215: 32257,
                35216: 33398,
                35217: 33489,
                35218: 34199,
                35219: 36960,
                35220: 37467,
                35221: 40219,
                35222: 22633,
                35223: 26044,
                35224: 27738,
                35225: 29989,
                35226: 20985,
                35227: 22830,
                35228: 22885,
                35229: 24448,
                35230: 24540,
                35231: 25276,
                35232: 26106,
                35233: 27178,
                35234: 27431,
                35235: 27572,
                35236: 29579,
                35237: 32705,
                35238: 35158,
                35239: 40236,
                35240: 40206,
                35241: 40644,
                35242: 23713,
                35243: 27798,
                35244: 33659,
                35245: 20740,
                35246: 23627,
                35247: 25014,
                35248: 33222,
                35249: 26742,
                35250: 29281,
                35251: 20057,
                35252: 20474,
                35253: 21368,
                35254: 24681,
                35255: 28201,
                35256: 31311,
                35257: 38899,
                35258: 19979,
                35259: 21270,
                35260: 20206,
                35261: 20309,
                35262: 20285,
                35263: 20385,
                35264: 20339,
                35265: 21152,
                35266: 21487,
                35267: 22025,
                35268: 22799,
                35269: 23233,
                35270: 23478,
                35271: 23521,
                35272: 31185,
                35273: 26247,
                35274: 26524,
                35275: 26550,
                35276: 27468,
                35277: 27827,
                35278: 28779,
                35279: 29634,
                35280: 31117,
                35281: 31166,
                35282: 31292,
                35283: 31623,
                35284: 33457,
                35285: 33499,
                35286: 33540,
                35287: 33655,
                35288: 33775,
                35289: 33747,
                35290: 34662,
                35291: 35506,
                35292: 22057,
                35293: 36008,
                35294: 36838,
                35295: 36942,
                35296: 38686,
                35297: 34442,
                35298: 20420,
                35299: 23784,
                35300: 25105,
                35301: 29273,
                35302: 30011,
                35303: 33253,
                35304: 33469,
                35305: 34558,
                35306: 36032,
                35307: 38597,
                35308: 39187,
                35309: 39381,
                35310: 20171,
                35311: 20250,
                35312: 35299,
                35313: 22238,
                35314: 22602,
                35315: 22730,
                35316: 24315,
                35317: 24555,
                35318: 24618,
                35319: 24724,
                35320: 24674,
                35321: 25040,
                35322: 25106,
                35323: 25296,
                35324: 25913,
                35392: 39745,
                35393: 26214,
                35394: 26800,
                35395: 28023,
                35396: 28784,
                35397: 30028,
                35398: 30342,
                35399: 32117,
                35400: 33445,
                35401: 34809,
                35402: 38283,
                35403: 38542,
                35404: 35997,
                35405: 20977,
                35406: 21182,
                35407: 22806,
                35408: 21683,
                35409: 23475,
                35410: 23830,
                35411: 24936,
                35412: 27010,
                35413: 28079,
                35414: 30861,
                35415: 33995,
                35416: 34903,
                35417: 35442,
                35418: 37799,
                35419: 39608,
                35420: 28012,
                35421: 39336,
                35422: 34521,
                35423: 22435,
                35424: 26623,
                35425: 34510,
                35426: 37390,
                35427: 21123,
                35428: 22151,
                35429: 21508,
                35430: 24275,
                35431: 25313,
                35432: 25785,
                35433: 26684,
                35434: 26680,
                35435: 27579,
                35436: 29554,
                35437: 30906,
                35438: 31339,
                35439: 35226,
                35440: 35282,
                35441: 36203,
                35442: 36611,
                35443: 37101,
                35444: 38307,
                35445: 38548,
                35446: 38761,
                35447: 23398,
                35448: 23731,
                35449: 27005,
                35450: 38989,
                35451: 38990,
                35452: 25499,
                35453: 31520,
                35454: 27179,
                35456: 27263,
                35457: 26806,
                35458: 39949,
                35459: 28511,
                35460: 21106,
                35461: 21917,
                35462: 24688,
                35463: 25324,
                35464: 27963,
                35465: 28167,
                35466: 28369,
                35467: 33883,
                35468: 35088,
                35469: 36676,
                35470: 19988,
                35471: 39993,
                35472: 21494,
                35473: 26907,
                35474: 27194,
                35475: 38788,
                35476: 26666,
                35477: 20828,
                35478: 31427,
                35479: 33970,
                35480: 37340,
                35481: 37772,
                35482: 22107,
                35483: 40232,
                35484: 26658,
                35485: 33541,
                35486: 33841,
                35487: 31909,
                35488: 21e3,
                35489: 33477,
                35490: 29926,
                35491: 20094,
                35492: 20355,
                35493: 20896,
                35494: 23506,
                35495: 21002,
                35496: 21208,
                35497: 21223,
                35498: 24059,
                35499: 21914,
                35500: 22570,
                35501: 23014,
                35502: 23436,
                35503: 23448,
                35504: 23515,
                35505: 24178,
                35506: 24185,
                35507: 24739,
                35508: 24863,
                35509: 24931,
                35510: 25022,
                35511: 25563,
                35512: 25954,
                35513: 26577,
                35514: 26707,
                35515: 26874,
                35516: 27454,
                35517: 27475,
                35518: 27735,
                35519: 28450,
                35520: 28567,
                35521: 28485,
                35522: 29872,
                35523: 29976,
                35524: 30435,
                35525: 30475,
                35526: 31487,
                35527: 31649,
                35528: 31777,
                35529: 32233,
                35530: 32566,
                35531: 32752,
                35532: 32925,
                35533: 33382,
                35534: 33694,
                35535: 35251,
                35536: 35532,
                35537: 36011,
                35538: 36996,
                35539: 37969,
                35540: 38291,
                35541: 38289,
                35542: 38306,
                35543: 38501,
                35544: 38867,
                35545: 39208,
                35546: 33304,
                35547: 20024,
                35548: 21547,
                35549: 23736,
                35550: 24012,
                35551: 29609,
                35552: 30284,
                35553: 30524,
                35554: 23721,
                35555: 32747,
                35556: 36107,
                35557: 38593,
                35558: 38929,
                35559: 38996,
                35560: 39e3,
                35561: 20225,
                35562: 20238,
                35563: 21361,
                35564: 21916,
                35565: 22120,
                35566: 22522,
                35567: 22855,
                35568: 23305,
                35569: 23492,
                35570: 23696,
                35571: 24076,
                35572: 24190,
                35573: 24524,
                35574: 25582,
                35575: 26426,
                35576: 26071,
                35577: 26082,
                35578: 26399,
                35579: 26827,
                35580: 26820,
                35648: 27231,
                35649: 24112,
                35650: 27589,
                35651: 27671,
                35652: 27773,
                35653: 30079,
                35654: 31048,
                35655: 23395,
                35656: 31232,
                35657: 32e3,
                35658: 24509,
                35659: 35215,
                35660: 35352,
                35661: 36020,
                35662: 36215,
                35663: 36556,
                35664: 36637,
                35665: 39138,
                35666: 39438,
                35667: 39740,
                35668: 20096,
                35669: 20605,
                35670: 20736,
                35671: 22931,
                35672: 23452,
                35673: 25135,
                35674: 25216,
                35675: 25836,
                35676: 27450,
                35677: 29344,
                35678: 30097,
                35679: 31047,
                35680: 32681,
                35681: 34811,
                35682: 35516,
                35683: 35696,
                35684: 25516,
                35685: 33738,
                35686: 38816,
                35687: 21513,
                35688: 21507,
                35689: 21931,
                35690: 26708,
                35691: 27224,
                35692: 35440,
                35693: 30759,
                35694: 26485,
                35695: 40653,
                35696: 21364,
                35697: 23458,
                35698: 33050,
                35699: 34384,
                35700: 36870,
                35701: 19992,
                35702: 20037,
                35703: 20167,
                35704: 20241,
                35705: 21450,
                35706: 21560,
                35707: 23470,
                35708: 24339,
                35709: 24613,
                35710: 25937,
                35712: 26429,
                35713: 27714,
                35714: 27762,
                35715: 27875,
                35716: 28792,
                35717: 29699,
                35718: 31350,
                35719: 31406,
                35720: 31496,
                35721: 32026,
                35722: 31998,
                35723: 32102,
                35724: 26087,
                35725: 29275,
                35726: 21435,
                35727: 23621,
                35728: 24040,
                35729: 25298,
                35730: 25312,
                35731: 25369,
                35732: 28192,
                35733: 34394,
                35734: 35377,
                35735: 36317,
                35736: 37624,
                35737: 28417,
                35738: 31142,
                35739: 39770,
                35740: 20136,
                35741: 20139,
                35742: 20140,
                35743: 20379,
                35744: 20384,
                35745: 20689,
                35746: 20807,
                35747: 31478,
                35748: 20849,
                35749: 20982,
                35750: 21332,
                35751: 21281,
                35752: 21375,
                35753: 21483,
                35754: 21932,
                35755: 22659,
                35756: 23777,
                35757: 24375,
                35758: 24394,
                35759: 24623,
                35760: 24656,
                35761: 24685,
                35762: 25375,
                35763: 25945,
                35764: 27211,
                35765: 27841,
                35766: 29378,
                35767: 29421,
                35768: 30703,
                35769: 33016,
                35770: 33029,
                35771: 33288,
                35772: 34126,
                35773: 37111,
                35774: 37857,
                35775: 38911,
                35776: 39255,
                35777: 39514,
                35778: 20208,
                35779: 20957,
                35780: 23597,
                35781: 26241,
                35782: 26989,
                35783: 23616,
                35784: 26354,
                35785: 26997,
                35786: 29577,
                35787: 26704,
                35788: 31873,
                35789: 20677,
                35790: 21220,
                35791: 22343,
                35792: 24062,
                35793: 37670,
                35794: 26020,
                35795: 27427,
                35796: 27453,
                35797: 29748,
                35798: 31105,
                35799: 31165,
                35800: 31563,
                35801: 32202,
                35802: 33465,
                35803: 33740,
                35804: 34943,
                35805: 35167,
                35806: 35641,
                35807: 36817,
                35808: 37329,
                35809: 21535,
                35810: 37504,
                35811: 20061,
                35812: 20534,
                35813: 21477,
                35814: 21306,
                35815: 29399,
                35816: 29590,
                35817: 30697,
                35818: 33510,
                35819: 36527,
                35820: 39366,
                35821: 39368,
                35822: 39378,
                35823: 20855,
                35824: 24858,
                35825: 34398,
                35826: 21936,
                35827: 31354,
                35828: 20598,
                35829: 23507,
                35830: 36935,
                35831: 38533,
                35832: 20018,
                35833: 27355,
                35834: 37351,
                35835: 23633,
                35836: 23624,
                35904: 25496,
                35905: 31391,
                35906: 27795,
                35907: 38772,
                35908: 36705,
                35909: 31402,
                35910: 29066,
                35911: 38536,
                35912: 31874,
                35913: 26647,
                35914: 32368,
                35915: 26705,
                35916: 37740,
                35917: 21234,
                35918: 21531,
                35919: 34219,
                35920: 35347,
                35921: 32676,
                35922: 36557,
                35923: 37089,
                35924: 21350,
                35925: 34952,
                35926: 31041,
                35927: 20418,
                35928: 20670,
                35929: 21009,
                35930: 20804,
                35931: 21843,
                35932: 22317,
                35933: 29674,
                35934: 22411,
                35935: 22865,
                35936: 24418,
                35937: 24452,
                35938: 24693,
                35939: 24950,
                35940: 24935,
                35941: 25001,
                35942: 25522,
                35943: 25658,
                35944: 25964,
                35945: 26223,
                35946: 26690,
                35947: 28179,
                35948: 30054,
                35949: 31293,
                35950: 31995,
                35951: 32076,
                35952: 32153,
                35953: 32331,
                35954: 32619,
                35955: 33550,
                35956: 33610,
                35957: 34509,
                35958: 35336,
                35959: 35427,
                35960: 35686,
                35961: 36605,
                35962: 38938,
                35963: 40335,
                35964: 33464,
                35965: 36814,
                35966: 39912,
                35968: 21127,
                35969: 25119,
                35970: 25731,
                35971: 28608,
                35972: 38553,
                35973: 26689,
                35974: 20625,
                35975: 27424,
                35976: 27770,
                35977: 28500,
                35978: 31348,
                35979: 32080,
                35980: 34880,
                35981: 35363,
                35982: 26376,
                35983: 20214,
                35984: 20537,
                35985: 20518,
                35986: 20581,
                35987: 20860,
                35988: 21048,
                35989: 21091,
                35990: 21927,
                35991: 22287,
                35992: 22533,
                35993: 23244,
                35994: 24314,
                35995: 25010,
                35996: 25080,
                35997: 25331,
                35998: 25458,
                35999: 26908,
                36e3: 27177,
                36001: 29309,
                36002: 29356,
                36003: 29486,
                36004: 30740,
                36005: 30831,
                36006: 32121,
                36007: 30476,
                36008: 32937,
                36009: 35211,
                36010: 35609,
                36011: 36066,
                36012: 36562,
                36013: 36963,
                36014: 37749,
                36015: 38522,
                36016: 38997,
                36017: 39443,
                36018: 40568,
                36019: 20803,
                36020: 21407,
                36021: 21427,
                36022: 24187,
                36023: 24358,
                36024: 28187,
                36025: 28304,
                36026: 29572,
                36027: 29694,
                36028: 32067,
                36029: 33335,
                36030: 35328,
                36031: 35578,
                36032: 38480,
                36033: 20046,
                36034: 20491,
                36035: 21476,
                36036: 21628,
                36037: 22266,
                36038: 22993,
                36039: 23396,
                36040: 24049,
                36041: 24235,
                36042: 24359,
                36043: 25144,
                36044: 25925,
                36045: 26543,
                36046: 28246,
                36047: 29392,
                36048: 31946,
                36049: 34996,
                36050: 32929,
                36051: 32993,
                36052: 33776,
                36053: 34382,
                36054: 35463,
                36055: 36328,
                36056: 37431,
                36057: 38599,
                36058: 39015,
                36059: 40723,
                36060: 20116,
                36061: 20114,
                36062: 20237,
                36063: 21320,
                36064: 21577,
                36065: 21566,
                36066: 23087,
                36067: 24460,
                36068: 24481,
                36069: 24735,
                36070: 26791,
                36071: 27278,
                36072: 29786,
                36073: 30849,
                36074: 35486,
                36075: 35492,
                36076: 35703,
                36077: 37264,
                36078: 20062,
                36079: 39881,
                36080: 20132,
                36081: 20348,
                36082: 20399,
                36083: 20505,
                36084: 20502,
                36085: 20809,
                36086: 20844,
                36087: 21151,
                36088: 21177,
                36089: 21246,
                36090: 21402,
                36091: 21475,
                36092: 21521,
                36160: 21518,
                36161: 21897,
                36162: 22353,
                36163: 22434,
                36164: 22909,
                36165: 23380,
                36166: 23389,
                36167: 23439,
                36168: 24037,
                36169: 24039,
                36170: 24055,
                36171: 24184,
                36172: 24195,
                36173: 24218,
                36174: 24247,
                36175: 24344,
                36176: 24658,
                36177: 24908,
                36178: 25239,
                36179: 25304,
                36180: 25511,
                36181: 25915,
                36182: 26114,
                36183: 26179,
                36184: 26356,
                36185: 26477,
                36186: 26657,
                36187: 26775,
                36188: 27083,
                36189: 27743,
                36190: 27946,
                36191: 28009,
                36192: 28207,
                36193: 28317,
                36194: 30002,
                36195: 30343,
                36196: 30828,
                36197: 31295,
                36198: 31968,
                36199: 32005,
                36200: 32024,
                36201: 32094,
                36202: 32177,
                36203: 32789,
                36204: 32771,
                36205: 32943,
                36206: 32945,
                36207: 33108,
                36208: 33167,
                36209: 33322,
                36210: 33618,
                36211: 34892,
                36212: 34913,
                36213: 35611,
                36214: 36002,
                36215: 36092,
                36216: 37066,
                36217: 37237,
                36218: 37489,
                36219: 30783,
                36220: 37628,
                36221: 38308,
                36222: 38477,
                36224: 38917,
                36225: 39321,
                36226: 39640,
                36227: 40251,
                36228: 21083,
                36229: 21163,
                36230: 21495,
                36231: 21512,
                36232: 22741,
                36233: 25335,
                36234: 28640,
                36235: 35946,
                36236: 36703,
                36237: 40633,
                36238: 20811,
                36239: 21051,
                36240: 21578,
                36241: 22269,
                36242: 31296,
                36243: 37239,
                36244: 40288,
                36245: 40658,
                36246: 29508,
                36247: 28425,
                36248: 33136,
                36249: 29969,
                36250: 24573,
                36251: 24794,
                36252: 39592,
                36253: 29403,
                36254: 36796,
                36255: 27492,
                36256: 38915,
                36257: 20170,
                36258: 22256,
                36259: 22372,
                36260: 22718,
                36261: 23130,
                36262: 24680,
                36263: 25031,
                36264: 26127,
                36265: 26118,
                36266: 26681,
                36267: 26801,
                36268: 28151,
                36269: 30165,
                36270: 32058,
                36271: 33390,
                36272: 39746,
                36273: 20123,
                36274: 20304,
                36275: 21449,
                36276: 21766,
                36277: 23919,
                36278: 24038,
                36279: 24046,
                36280: 26619,
                36281: 27801,
                36282: 29811,
                36283: 30722,
                36284: 35408,
                36285: 37782,
                36286: 35039,
                36287: 22352,
                36288: 24231,
                36289: 25387,
                36290: 20661,
                36291: 20652,
                36292: 20877,
                36293: 26368,
                36294: 21705,
                36295: 22622,
                36296: 22971,
                36297: 23472,
                36298: 24425,
                36299: 25165,
                36300: 25505,
                36301: 26685,
                36302: 27507,
                36303: 28168,
                36304: 28797,
                36305: 37319,
                36306: 29312,
                36307: 30741,
                36308: 30758,
                36309: 31085,
                36310: 25998,
                36311: 32048,
                36312: 33756,
                36313: 35009,
                36314: 36617,
                36315: 38555,
                36316: 21092,
                36317: 22312,
                36318: 26448,
                36319: 32618,
                36320: 36001,
                36321: 20916,
                36322: 22338,
                36323: 38442,
                36324: 22586,
                36325: 27018,
                36326: 32948,
                36327: 21682,
                36328: 23822,
                36329: 22524,
                36330: 30869,
                36331: 40442,
                36332: 20316,
                36333: 21066,
                36334: 21643,
                36335: 25662,
                36336: 26152,
                36337: 26388,
                36338: 26613,
                36339: 31364,
                36340: 31574,
                36341: 32034,
                36342: 37679,
                36343: 26716,
                36344: 39853,
                36345: 31545,
                36346: 21273,
                36347: 20874,
                36348: 21047,
                36416: 23519,
                36417: 25334,
                36418: 25774,
                36419: 25830,
                36420: 26413,
                36421: 27578,
                36422: 34217,
                36423: 38609,
                36424: 30352,
                36425: 39894,
                36426: 25420,
                36427: 37638,
                36428: 39851,
                36429: 30399,
                36430: 26194,
                36431: 19977,
                36432: 20632,
                36433: 21442,
                36434: 23665,
                36435: 24808,
                36436: 25746,
                36437: 25955,
                36438: 26719,
                36439: 29158,
                36440: 29642,
                36441: 29987,
                36442: 31639,
                36443: 32386,
                36444: 34453,
                36445: 35715,
                36446: 36059,
                36447: 37240,
                36448: 39184,
                36449: 26028,
                36450: 26283,
                36451: 27531,
                36452: 20181,
                36453: 20180,
                36454: 20282,
                36455: 20351,
                36456: 21050,
                36457: 21496,
                36458: 21490,
                36459: 21987,
                36460: 22235,
                36461: 22763,
                36462: 22987,
                36463: 22985,
                36464: 23039,
                36465: 23376,
                36466: 23629,
                36467: 24066,
                36468: 24107,
                36469: 24535,
                36470: 24605,
                36471: 25351,
                36472: 25903,
                36473: 23388,
                36474: 26031,
                36475: 26045,
                36476: 26088,
                36477: 26525,
                36478: 27490,
                36480: 27515,
                36481: 27663,
                36482: 29509,
                36483: 31049,
                36484: 31169,
                36485: 31992,
                36486: 32025,
                36487: 32043,
                36488: 32930,
                36489: 33026,
                36490: 33267,
                36491: 35222,
                36492: 35422,
                36493: 35433,
                36494: 35430,
                36495: 35468,
                36496: 35566,
                36497: 36039,
                36498: 36060,
                36499: 38604,
                36500: 39164,
                36501: 27503,
                36502: 20107,
                36503: 20284,
                36504: 20365,
                36505: 20816,
                36506: 23383,
                36507: 23546,
                36508: 24904,
                36509: 25345,
                36510: 26178,
                36511: 27425,
                36512: 28363,
                36513: 27835,
                36514: 29246,
                36515: 29885,
                36516: 30164,
                36517: 30913,
                36518: 31034,
                36519: 32780,
                36520: 32819,
                36521: 33258,
                36522: 33940,
                36523: 36766,
                36524: 27728,
                36525: 40575,
                36526: 24335,
                36527: 35672,
                36528: 40235,
                36529: 31482,
                36530: 36600,
                36531: 23437,
                36532: 38635,
                36533: 19971,
                36534: 21489,
                36535: 22519,
                36536: 22833,
                36537: 23241,
                36538: 23460,
                36539: 24713,
                36540: 28287,
                36541: 28422,
                36542: 30142,
                36543: 36074,
                36544: 23455,
                36545: 34048,
                36546: 31712,
                36547: 20594,
                36548: 26612,
                36549: 33437,
                36550: 23649,
                36551: 34122,
                36552: 32286,
                36553: 33294,
                36554: 20889,
                36555: 23556,
                36556: 25448,
                36557: 36198,
                36558: 26012,
                36559: 29038,
                36560: 31038,
                36561: 32023,
                36562: 32773,
                36563: 35613,
                36564: 36554,
                36565: 36974,
                36566: 34503,
                36567: 37034,
                36568: 20511,
                36569: 21242,
                36570: 23610,
                36571: 26451,
                36572: 28796,
                36573: 29237,
                36574: 37196,
                36575: 37320,
                36576: 37675,
                36577: 33509,
                36578: 23490,
                36579: 24369,
                36580: 24825,
                36581: 20027,
                36582: 21462,
                36583: 23432,
                36584: 25163,
                36585: 26417,
                36586: 27530,
                36587: 29417,
                36588: 29664,
                36589: 31278,
                36590: 33131,
                36591: 36259,
                36592: 37202,
                36593: 39318,
                36594: 20754,
                36595: 21463,
                36596: 21610,
                36597: 23551,
                36598: 25480,
                36599: 27193,
                36600: 32172,
                36601: 38656,
                36602: 22234,
                36603: 21454,
                36604: 21608,
                36672: 23447,
                36673: 23601,
                36674: 24030,
                36675: 20462,
                36676: 24833,
                36677: 25342,
                36678: 27954,
                36679: 31168,
                36680: 31179,
                36681: 32066,
                36682: 32333,
                36683: 32722,
                36684: 33261,
                36685: 33311,
                36686: 33936,
                36687: 34886,
                36688: 35186,
                36689: 35728,
                36690: 36468,
                36691: 36655,
                36692: 36913,
                36693: 37195,
                36694: 37228,
                36695: 38598,
                36696: 37276,
                36697: 20160,
                36698: 20303,
                36699: 20805,
                36700: 21313,
                36701: 24467,
                36702: 25102,
                36703: 26580,
                36704: 27713,
                36705: 28171,
                36706: 29539,
                36707: 32294,
                36708: 37325,
                36709: 37507,
                36710: 21460,
                36711: 22809,
                36712: 23487,
                36713: 28113,
                36714: 31069,
                36715: 32302,
                36716: 31899,
                36717: 22654,
                36718: 29087,
                36719: 20986,
                36720: 34899,
                36721: 36848,
                36722: 20426,
                36723: 23803,
                36724: 26149,
                36725: 30636,
                36726: 31459,
                36727: 33308,
                36728: 39423,
                36729: 20934,
                36730: 24490,
                36731: 26092,
                36732: 26991,
                36733: 27529,
                36734: 28147,
                36736: 28310,
                36737: 28516,
                36738: 30462,
                36739: 32020,
                36740: 24033,
                36741: 36981,
                36742: 37255,
                36743: 38918,
                36744: 20966,
                36745: 21021,
                36746: 25152,
                36747: 26257,
                36748: 26329,
                36749: 28186,
                36750: 24246,
                36751: 32210,
                36752: 32626,
                36753: 26360,
                36754: 34223,
                36755: 34295,
                36756: 35576,
                36757: 21161,
                36758: 21465,
                36759: 22899,
                36760: 24207,
                36761: 24464,
                36762: 24661,
                36763: 37604,
                36764: 38500,
                36765: 20663,
                36766: 20767,
                36767: 21213,
                36768: 21280,
                36769: 21319,
                36770: 21484,
                36771: 21736,
                36772: 21830,
                36773: 21809,
                36774: 22039,
                36775: 22888,
                36776: 22974,
                36777: 23100,
                36778: 23477,
                36779: 23558,
                36780: 23567,
                36781: 23569,
                36782: 23578,
                36783: 24196,
                36784: 24202,
                36785: 24288,
                36786: 24432,
                36787: 25215,
                36788: 25220,
                36789: 25307,
                36790: 25484,
                36791: 25463,
                36792: 26119,
                36793: 26124,
                36794: 26157,
                36795: 26230,
                36796: 26494,
                36797: 26786,
                36798: 27167,
                36799: 27189,
                36800: 27836,
                36801: 28040,
                36802: 28169,
                36803: 28248,
                36804: 28988,
                36805: 28966,
                36806: 29031,
                36807: 30151,
                36808: 30465,
                36809: 30813,
                36810: 30977,
                36811: 31077,
                36812: 31216,
                36813: 31456,
                36814: 31505,
                36815: 31911,
                36816: 32057,
                36817: 32918,
                36818: 33750,
                36819: 33931,
                36820: 34121,
                36821: 34909,
                36822: 35059,
                36823: 35359,
                36824: 35388,
                36825: 35412,
                36826: 35443,
                36827: 35937,
                36828: 36062,
                36829: 37284,
                36830: 37478,
                36831: 37758,
                36832: 37912,
                36833: 38556,
                36834: 38808,
                36835: 19978,
                36836: 19976,
                36837: 19998,
                36838: 20055,
                36839: 20887,
                36840: 21104,
                36841: 22478,
                36842: 22580,
                36843: 22732,
                36844: 23330,
                36845: 24120,
                36846: 24773,
                36847: 25854,
                36848: 26465,
                36849: 26454,
                36850: 27972,
                36851: 29366,
                36852: 30067,
                36853: 31331,
                36854: 33976,
                36855: 35698,
                36856: 37304,
                36857: 37664,
                36858: 22065,
                36859: 22516,
                36860: 39166,
                36928: 25325,
                36929: 26893,
                36930: 27542,
                36931: 29165,
                36932: 32340,
                36933: 32887,
                36934: 33394,
                36935: 35302,
                36936: 39135,
                36937: 34645,
                36938: 36785,
                36939: 23611,
                36940: 20280,
                36941: 20449,
                36942: 20405,
                36943: 21767,
                36944: 23072,
                36945: 23517,
                36946: 23529,
                36947: 24515,
                36948: 24910,
                36949: 25391,
                36950: 26032,
                36951: 26187,
                36952: 26862,
                36953: 27035,
                36954: 28024,
                36955: 28145,
                36956: 30003,
                36957: 30137,
                36958: 30495,
                36959: 31070,
                36960: 31206,
                36961: 32051,
                36962: 33251,
                36963: 33455,
                36964: 34218,
                36965: 35242,
                36966: 35386,
                36967: 36523,
                36968: 36763,
                36969: 36914,
                36970: 37341,
                36971: 38663,
                36972: 20154,
                36973: 20161,
                36974: 20995,
                36975: 22645,
                36976: 22764,
                36977: 23563,
                36978: 29978,
                36979: 23613,
                36980: 33102,
                36981: 35338,
                36982: 36805,
                36983: 38499,
                36984: 38765,
                36985: 31525,
                36986: 35535,
                36987: 38920,
                36988: 37218,
                36989: 22259,
                36990: 21416,
                36992: 36887,
                36993: 21561,
                36994: 22402,
                36995: 24101,
                36996: 25512,
                36997: 27700,
                36998: 28810,
                36999: 30561,
                37e3: 31883,
                37001: 32736,
                37002: 34928,
                37003: 36930,
                37004: 37204,
                37005: 37648,
                37006: 37656,
                37007: 38543,
                37008: 29790,
                37009: 39620,
                37010: 23815,
                37011: 23913,
                37012: 25968,
                37013: 26530,
                37014: 36264,
                37015: 38619,
                37016: 25454,
                37017: 26441,
                37018: 26905,
                37019: 33733,
                37020: 38935,
                37021: 38592,
                37022: 35070,
                37023: 28548,
                37024: 25722,
                37025: 23544,
                37026: 19990,
                37027: 28716,
                37028: 30045,
                37029: 26159,
                37030: 20932,
                37031: 21046,
                37032: 21218,
                37033: 22995,
                37034: 24449,
                37035: 24615,
                37036: 25104,
                37037: 25919,
                37038: 25972,
                37039: 26143,
                37040: 26228,
                37041: 26866,
                37042: 26646,
                37043: 27491,
                37044: 28165,
                37045: 29298,
                37046: 29983,
                37047: 30427,
                37048: 31934,
                37049: 32854,
                37050: 22768,
                37051: 35069,
                37052: 35199,
                37053: 35488,
                37054: 35475,
                37055: 35531,
                37056: 36893,
                37057: 37266,
                37058: 38738,
                37059: 38745,
                37060: 25993,
                37061: 31246,
                37062: 33030,
                37063: 38587,
                37064: 24109,
                37065: 24796,
                37066: 25114,
                37067: 26021,
                37068: 26132,
                37069: 26512,
                37070: 30707,
                37071: 31309,
                37072: 31821,
                37073: 32318,
                37074: 33034,
                37075: 36012,
                37076: 36196,
                37077: 36321,
                37078: 36447,
                37079: 30889,
                37080: 20999,
                37081: 25305,
                37082: 25509,
                37083: 25666,
                37084: 25240,
                37085: 35373,
                37086: 31363,
                37087: 31680,
                37088: 35500,
                37089: 38634,
                37090: 32118,
                37091: 33292,
                37092: 34633,
                37093: 20185,
                37094: 20808,
                37095: 21315,
                37096: 21344,
                37097: 23459,
                37098: 23554,
                37099: 23574,
                37100: 24029,
                37101: 25126,
                37102: 25159,
                37103: 25776,
                37104: 26643,
                37105: 26676,
                37106: 27849,
                37107: 27973,
                37108: 27927,
                37109: 26579,
                37110: 28508,
                37111: 29006,
                37112: 29053,
                37113: 26059,
                37114: 31359,
                37115: 31661,
                37116: 32218,
                37184: 32330,
                37185: 32680,
                37186: 33146,
                37187: 33307,
                37188: 33337,
                37189: 34214,
                37190: 35438,
                37191: 36046,
                37192: 36341,
                37193: 36984,
                37194: 36983,
                37195: 37549,
                37196: 37521,
                37197: 38275,
                37198: 39854,
                37199: 21069,
                37200: 21892,
                37201: 28472,
                37202: 28982,
                37203: 20840,
                37204: 31109,
                37205: 32341,
                37206: 33203,
                37207: 31950,
                37208: 22092,
                37209: 22609,
                37210: 23720,
                37211: 25514,
                37212: 26366,
                37213: 26365,
                37214: 26970,
                37215: 29401,
                37216: 30095,
                37217: 30094,
                37218: 30990,
                37219: 31062,
                37220: 31199,
                37221: 31895,
                37222: 32032,
                37223: 32068,
                37224: 34311,
                37225: 35380,
                37226: 38459,
                37227: 36961,
                37228: 40736,
                37229: 20711,
                37230: 21109,
                37231: 21452,
                37232: 21474,
                37233: 20489,
                37234: 21930,
                37235: 22766,
                37236: 22863,
                37237: 29245,
                37238: 23435,
                37239: 23652,
                37240: 21277,
                37241: 24803,
                37242: 24819,
                37243: 25436,
                37244: 25475,
                37245: 25407,
                37246: 25531,
                37248: 25805,
                37249: 26089,
                37250: 26361,
                37251: 24035,
                37252: 27085,
                37253: 27133,
                37254: 28437,
                37255: 29157,
                37256: 20105,
                37257: 30185,
                37258: 30456,
                37259: 31379,
                37260: 31967,
                37261: 32207,
                37262: 32156,
                37263: 32865,
                37264: 33609,
                37265: 33624,
                37266: 33900,
                37267: 33980,
                37268: 34299,
                37269: 35013,
                37270: 36208,
                37271: 36865,
                37272: 36973,
                37273: 37783,
                37274: 38684,
                37275: 39442,
                37276: 20687,
                37277: 22679,
                37278: 24974,
                37279: 33235,
                37280: 34101,
                37281: 36104,
                37282: 36896,
                37283: 20419,
                37284: 20596,
                37285: 21063,
                37286: 21363,
                37287: 24687,
                37288: 25417,
                37289: 26463,
                37290: 28204,
                37291: 36275,
                37292: 36895,
                37293: 20439,
                37294: 23646,
                37295: 36042,
                37296: 26063,
                37297: 32154,
                37298: 21330,
                37299: 34966,
                37300: 20854,
                37301: 25539,
                37302: 23384,
                37303: 23403,
                37304: 23562,
                37305: 25613,
                37306: 26449,
                37307: 36956,
                37308: 20182,
                37309: 22810,
                37310: 22826,
                37311: 27760,
                37312: 35409,
                37313: 21822,
                37314: 22549,
                37315: 22949,
                37316: 24816,
                37317: 25171,
                37318: 26561,
                37319: 33333,
                37320: 26965,
                37321: 38464,
                37322: 39364,
                37323: 39464,
                37324: 20307,
                37325: 22534,
                37326: 23550,
                37327: 32784,
                37328: 23729,
                37329: 24111,
                37330: 24453,
                37331: 24608,
                37332: 24907,
                37333: 25140,
                37334: 26367,
                37335: 27888,
                37336: 28382,
                37337: 32974,
                37338: 33151,
                37339: 33492,
                37340: 34955,
                37341: 36024,
                37342: 36864,
                37343: 36910,
                37344: 38538,
                37345: 40667,
                37346: 39899,
                37347: 20195,
                37348: 21488,
                37349: 22823,
                37350: 31532,
                37351: 37261,
                37352: 38988,
                37353: 40441,
                37354: 28381,
                37355: 28711,
                37356: 21331,
                37357: 21828,
                37358: 23429,
                37359: 25176,
                37360: 25246,
                37361: 25299,
                37362: 27810,
                37363: 28655,
                37364: 29730,
                37365: 35351,
                37366: 37944,
                37367: 28609,
                37368: 35582,
                37369: 33592,
                37370: 20967,
                37371: 34552,
                37372: 21482,
                37440: 21481,
                37441: 20294,
                37442: 36948,
                37443: 36784,
                37444: 22890,
                37445: 33073,
                37446: 24061,
                37447: 31466,
                37448: 36799,
                37449: 26842,
                37450: 35895,
                37451: 29432,
                37452: 40008,
                37453: 27197,
                37454: 35504,
                37455: 20025,
                37456: 21336,
                37457: 22022,
                37458: 22374,
                37459: 25285,
                37460: 25506,
                37461: 26086,
                37462: 27470,
                37463: 28129,
                37464: 28251,
                37465: 28845,
                37466: 30701,
                37467: 31471,
                37468: 31658,
                37469: 32187,
                37470: 32829,
                37471: 32966,
                37472: 34507,
                37473: 35477,
                37474: 37723,
                37475: 22243,
                37476: 22727,
                37477: 24382,
                37478: 26029,
                37479: 26262,
                37480: 27264,
                37481: 27573,
                37482: 30007,
                37483: 35527,
                37484: 20516,
                37485: 30693,
                37486: 22320,
                37487: 24347,
                37488: 24677,
                37489: 26234,
                37490: 27744,
                37491: 30196,
                37492: 31258,
                37493: 32622,
                37494: 33268,
                37495: 34584,
                37496: 36933,
                37497: 39347,
                37498: 31689,
                37499: 30044,
                37500: 31481,
                37501: 31569,
                37502: 33988,
                37504: 36880,
                37505: 31209,
                37506: 31378,
                37507: 33590,
                37508: 23265,
                37509: 30528,
                37510: 20013,
                37511: 20210,
                37512: 23449,
                37513: 24544,
                37514: 25277,
                37515: 26172,
                37516: 26609,
                37517: 27880,
                37518: 34411,
                37519: 34935,
                37520: 35387,
                37521: 37198,
                37522: 37619,
                37523: 39376,
                37524: 27159,
                37525: 28710,
                37526: 29482,
                37527: 33511,
                37528: 33879,
                37529: 36015,
                37530: 19969,
                37531: 20806,
                37532: 20939,
                37533: 21899,
                37534: 23541,
                37535: 24086,
                37536: 24115,
                37537: 24193,
                37538: 24340,
                37539: 24373,
                37540: 24427,
                37541: 24500,
                37542: 25074,
                37543: 25361,
                37544: 26274,
                37545: 26397,
                37546: 28526,
                37547: 29266,
                37548: 30010,
                37549: 30522,
                37550: 32884,
                37551: 33081,
                37552: 33144,
                37553: 34678,
                37554: 35519,
                37555: 35548,
                37556: 36229,
                37557: 36339,
                37558: 37530,
                37559: 38263,
                37560: 38914,
                37561: 40165,
                37562: 21189,
                37563: 25431,
                37564: 30452,
                37565: 26389,
                37566: 27784,
                37567: 29645,
                37568: 36035,
                37569: 37806,
                37570: 38515,
                37571: 27941,
                37572: 22684,
                37573: 26894,
                37574: 27084,
                37575: 36861,
                37576: 37786,
                37577: 30171,
                37578: 36890,
                37579: 22618,
                37580: 26626,
                37581: 25524,
                37582: 27131,
                37583: 20291,
                37584: 28460,
                37585: 26584,
                37586: 36795,
                37587: 34086,
                37588: 32180,
                37589: 37716,
                37590: 26943,
                37591: 28528,
                37592: 22378,
                37593: 22775,
                37594: 23340,
                37595: 32044,
                37596: 29226,
                37597: 21514,
                37598: 37347,
                37599: 40372,
                37600: 20141,
                37601: 20302,
                37602: 20572,
                37603: 20597,
                37604: 21059,
                37605: 35998,
                37606: 21576,
                37607: 22564,
                37608: 23450,
                37609: 24093,
                37610: 24213,
                37611: 24237,
                37612: 24311,
                37613: 24351,
                37614: 24716,
                37615: 25269,
                37616: 25402,
                37617: 25552,
                37618: 26799,
                37619: 27712,
                37620: 30855,
                37621: 31118,
                37622: 31243,
                37623: 32224,
                37624: 33351,
                37625: 35330,
                37626: 35558,
                37627: 36420,
                37628: 36883,
                37696: 37048,
                37697: 37165,
                37698: 37336,
                37699: 40718,
                37700: 27877,
                37701: 25688,
                37702: 25826,
                37703: 25973,
                37704: 28404,
                37705: 30340,
                37706: 31515,
                37707: 36969,
                37708: 37841,
                37709: 28346,
                37710: 21746,
                37711: 24505,
                37712: 25764,
                37713: 36685,
                37714: 36845,
                37715: 37444,
                37716: 20856,
                37717: 22635,
                37718: 22825,
                37719: 23637,
                37720: 24215,
                37721: 28155,
                37722: 32399,
                37723: 29980,
                37724: 36028,
                37725: 36578,
                37726: 39003,
                37727: 28857,
                37728: 20253,
                37729: 27583,
                37730: 28593,
                37731: 3e4,
                37732: 38651,
                37733: 20814,
                37734: 21520,
                37735: 22581,
                37736: 22615,
                37737: 22956,
                37738: 23648,
                37739: 24466,
                37740: 26007,
                37741: 26460,
                37742: 28193,
                37743: 30331,
                37744: 33759,
                37745: 36077,
                37746: 36884,
                37747: 37117,
                37748: 37709,
                37749: 30757,
                37750: 30778,
                37751: 21162,
                37752: 24230,
                37753: 22303,
                37754: 22900,
                37755: 24594,
                37756: 20498,
                37757: 20826,
                37758: 20908,
                37760: 20941,
                37761: 20992,
                37762: 21776,
                37763: 22612,
                37764: 22616,
                37765: 22871,
                37766: 23445,
                37767: 23798,
                37768: 23947,
                37769: 24764,
                37770: 25237,
                37771: 25645,
                37772: 26481,
                37773: 26691,
                37774: 26812,
                37775: 26847,
                37776: 30423,
                37777: 28120,
                37778: 28271,
                37779: 28059,
                37780: 28783,
                37781: 29128,
                37782: 24403,
                37783: 30168,
                37784: 31095,
                37785: 31561,
                37786: 31572,
                37787: 31570,
                37788: 31958,
                37789: 32113,
                37790: 21040,
                37791: 33891,
                37792: 34153,
                37793: 34276,
                37794: 35342,
                37795: 35588,
                37796: 35910,
                37797: 36367,
                37798: 36867,
                37799: 36879,
                37800: 37913,
                37801: 38518,
                37802: 38957,
                37803: 39472,
                37804: 38360,
                37805: 20685,
                37806: 21205,
                37807: 21516,
                37808: 22530,
                37809: 23566,
                37810: 24999,
                37811: 25758,
                37812: 27934,
                37813: 30643,
                37814: 31461,
                37815: 33012,
                37816: 33796,
                37817: 36947,
                37818: 37509,
                37819: 23776,
                37820: 40199,
                37821: 21311,
                37822: 24471,
                37823: 24499,
                37824: 28060,
                37825: 29305,
                37826: 30563,
                37827: 31167,
                37828: 31716,
                37829: 27602,
                37830: 29420,
                37831: 35501,
                37832: 26627,
                37833: 27233,
                37834: 20984,
                37835: 31361,
                37836: 26932,
                37837: 23626,
                37838: 40182,
                37839: 33515,
                37840: 23493,
                37841: 37193,
                37842: 28702,
                37843: 22136,
                37844: 23663,
                37845: 24775,
                37846: 25958,
                37847: 27788,
                37848: 35930,
                37849: 36929,
                37850: 38931,
                37851: 21585,
                37852: 26311,
                37853: 37389,
                37854: 22856,
                37855: 37027,
                37856: 20869,
                37857: 20045,
                37858: 20970,
                37859: 34201,
                37860: 35598,
                37861: 28760,
                37862: 25466,
                37863: 37707,
                37864: 26978,
                37865: 39348,
                37866: 32260,
                37867: 30071,
                37868: 21335,
                37869: 26976,
                37870: 36575,
                37871: 38627,
                37872: 27741,
                37873: 20108,
                37874: 23612,
                37875: 24336,
                37876: 36841,
                37877: 21250,
                37878: 36049,
                37879: 32905,
                37880: 34425,
                37881: 24319,
                37882: 26085,
                37883: 20083,
                37884: 20837,
                37952: 22914,
                37953: 23615,
                37954: 38894,
                37955: 20219,
                37956: 22922,
                37957: 24525,
                37958: 35469,
                37959: 28641,
                37960: 31152,
                37961: 31074,
                37962: 23527,
                37963: 33905,
                37964: 29483,
                37965: 29105,
                37966: 24180,
                37967: 24565,
                37968: 25467,
                37969: 25754,
                37970: 29123,
                37971: 31896,
                37972: 20035,
                37973: 24316,
                37974: 20043,
                37975: 22492,
                37976: 22178,
                37977: 24745,
                37978: 28611,
                37979: 32013,
                37980: 33021,
                37981: 33075,
                37982: 33215,
                37983: 36786,
                37984: 35223,
                37985: 34468,
                37986: 24052,
                37987: 25226,
                37988: 25773,
                37989: 35207,
                37990: 26487,
                37991: 27874,
                37992: 27966,
                37993: 29750,
                37994: 30772,
                37995: 23110,
                37996: 32629,
                37997: 33453,
                37998: 39340,
                37999: 20467,
                38e3: 24259,
                38001: 25309,
                38002: 25490,
                38003: 25943,
                38004: 26479,
                38005: 30403,
                38006: 29260,
                38007: 32972,
                38008: 32954,
                38009: 36649,
                38010: 37197,
                38011: 20493,
                38012: 22521,
                38013: 23186,
                38014: 26757,
                38016: 26995,
                38017: 29028,
                38018: 29437,
                38019: 36023,
                38020: 22770,
                38021: 36064,
                38022: 38506,
                38023: 36889,
                38024: 34687,
                38025: 31204,
                38026: 30695,
                38027: 33833,
                38028: 20271,
                38029: 21093,
                38030: 21338,
                38031: 25293,
                38032: 26575,
                38033: 27850,
                38034: 30333,
                38035: 31636,
                38036: 31893,
                38037: 33334,
                38038: 34180,
                38039: 36843,
                38040: 26333,
                38041: 28448,
                38042: 29190,
                38043: 32283,
                38044: 33707,
                38045: 39361,
                38046: 40614,
                38047: 20989,
                38048: 31665,
                38049: 30834,
                38050: 31672,
                38051: 32903,
                38052: 31560,
                38053: 27368,
                38054: 24161,
                38055: 32908,
                38056: 30033,
                38057: 30048,
                38058: 20843,
                38059: 37474,
                38060: 28300,
                38061: 30330,
                38062: 37271,
                38063: 39658,
                38064: 20240,
                38065: 32624,
                38066: 25244,
                38067: 31567,
                38068: 38309,
                38069: 40169,
                38070: 22138,
                38071: 22617,
                38072: 34532,
                38073: 38588,
                38074: 20276,
                38075: 21028,
                38076: 21322,
                38077: 21453,
                38078: 21467,
                38079: 24070,
                38080: 25644,
                38081: 26001,
                38082: 26495,
                38083: 27710,
                38084: 27726,
                38085: 29256,
                38086: 29359,
                38087: 29677,
                38088: 30036,
                38089: 32321,
                38090: 33324,
                38091: 34281,
                38092: 36009,
                38093: 31684,
                38094: 37318,
                38095: 29033,
                38096: 38930,
                38097: 39151,
                38098: 25405,
                38099: 26217,
                38100: 30058,
                38101: 30436,
                38102: 30928,
                38103: 34115,
                38104: 34542,
                38105: 21290,
                38106: 21329,
                38107: 21542,
                38108: 22915,
                38109: 24199,
                38110: 24444,
                38111: 24754,
                38112: 25161,
                38113: 25209,
                38114: 25259,
                38115: 26e3,
                38116: 27604,
                38117: 27852,
                38118: 30130,
                38119: 30382,
                38120: 30865,
                38121: 31192,
                38122: 32203,
                38123: 32631,
                38124: 32933,
                38125: 34987,
                38126: 35513,
                38127: 36027,
                38128: 36991,
                38129: 38750,
                38130: 39131,
                38131: 27147,
                38132: 31800,
                38133: 20633,
                38134: 23614,
                38135: 24494,
                38136: 26503,
                38137: 27608,
                38138: 29749,
                38139: 30473,
                38140: 32654,
                38208: 40763,
                38209: 26570,
                38210: 31255,
                38211: 21305,
                38212: 30091,
                38213: 39661,
                38214: 24422,
                38215: 33181,
                38216: 33777,
                38217: 32920,
                38218: 24380,
                38219: 24517,
                38220: 30050,
                38221: 31558,
                38222: 36924,
                38223: 26727,
                38224: 23019,
                38225: 23195,
                38226: 32016,
                38227: 30334,
                38228: 35628,
                38229: 20469,
                38230: 24426,
                38231: 27161,
                38232: 27703,
                38233: 28418,
                38234: 29922,
                38235: 31080,
                38236: 34920,
                38237: 35413,
                38238: 35961,
                38239: 24287,
                38240: 25551,
                38241: 30149,
                38242: 31186,
                38243: 33495,
                38244: 37672,
                38245: 37618,
                38246: 33948,
                38247: 34541,
                38248: 39981,
                38249: 21697,
                38250: 24428,
                38251: 25996,
                38252: 27996,
                38253: 28693,
                38254: 36007,
                38255: 36051,
                38256: 38971,
                38257: 25935,
                38258: 29942,
                38259: 19981,
                38260: 20184,
                38261: 22496,
                38262: 22827,
                38263: 23142,
                38264: 23500,
                38265: 20904,
                38266: 24067,
                38267: 24220,
                38268: 24598,
                38269: 25206,
                38270: 25975,
                38272: 26023,
                38273: 26222,
                38274: 28014,
                38275: 29238,
                38276: 31526,
                38277: 33104,
                38278: 33178,
                38279: 33433,
                38280: 35676,
                38281: 36e3,
                38282: 36070,
                38283: 36212,
                38284: 38428,
                38285: 38468,
                38286: 20398,
                38287: 25771,
                38288: 27494,
                38289: 33310,
                38290: 33889,
                38291: 34154,
                38292: 37096,
                38293: 23553,
                38294: 26963,
                38295: 39080,
                38296: 33914,
                38297: 34135,
                38298: 20239,
                38299: 21103,
                38300: 24489,
                38301: 24133,
                38302: 26381,
                38303: 31119,
                38304: 33145,
                38305: 35079,
                38306: 35206,
                38307: 28149,
                38308: 24343,
                38309: 25173,
                38310: 27832,
                38311: 20175,
                38312: 29289,
                38313: 39826,
                38314: 20998,
                38315: 21563,
                38316: 22132,
                38317: 22707,
                38318: 24996,
                38319: 25198,
                38320: 28954,
                38321: 22894,
                38322: 31881,
                38323: 31966,
                38324: 32027,
                38325: 38640,
                38326: 25991,
                38327: 32862,
                38328: 19993,
                38329: 20341,
                38330: 20853,
                38331: 22592,
                38332: 24163,
                38333: 24179,
                38334: 24330,
                38335: 26564,
                38336: 20006,
                38337: 34109,
                38338: 38281,
                38339: 38491,
                38340: 31859,
                38341: 38913,
                38342: 20731,
                38343: 22721,
                38344: 30294,
                38345: 30887,
                38346: 21029,
                38347: 30629,
                38348: 34065,
                38349: 31622,
                38350: 20559,
                38351: 22793,
                38352: 29255,
                38353: 31687,
                38354: 32232,
                38355: 36794,
                38356: 36820,
                38357: 36941,
                38358: 20415,
                38359: 21193,
                38360: 23081,
                38361: 24321,
                38362: 38829,
                38363: 20445,
                38364: 33303,
                38365: 37610,
                38366: 22275,
                38367: 25429,
                38368: 27497,
                38369: 29995,
                38370: 35036,
                38371: 36628,
                38372: 31298,
                38373: 21215,
                38374: 22675,
                38375: 24917,
                38376: 25098,
                38377: 26286,
                38378: 27597,
                38379: 31807,
                38380: 33769,
                38381: 20515,
                38382: 20472,
                38383: 21253,
                38384: 21574,
                38385: 22577,
                38386: 22857,
                38387: 23453,
                38388: 23792,
                38389: 23791,
                38390: 23849,
                38391: 24214,
                38392: 25265,
                38393: 25447,
                38394: 25918,
                38395: 26041,
                38396: 26379,
                38464: 27861,
                38465: 27873,
                38466: 28921,
                38467: 30770,
                38468: 32299,
                38469: 32990,
                38470: 33459,
                38471: 33804,
                38472: 34028,
                38473: 34562,
                38474: 35090,
                38475: 35370,
                38476: 35914,
                38477: 37030,
                38478: 37586,
                38479: 39165,
                38480: 40179,
                38481: 40300,
                38482: 20047,
                38483: 20129,
                38484: 20621,
                38485: 21078,
                38486: 22346,
                38487: 22952,
                38488: 24125,
                38489: 24536,
                38490: 24537,
                38491: 25151,
                38492: 26292,
                38493: 26395,
                38494: 26576,
                38495: 26834,
                38496: 20882,
                38497: 32033,
                38498: 32938,
                38499: 33192,
                38500: 35584,
                38501: 35980,
                38502: 36031,
                38503: 37502,
                38504: 38450,
                38505: 21536,
                38506: 38956,
                38507: 21271,
                38508: 20693,
                38509: 21340,
                38510: 22696,
                38511: 25778,
                38512: 26420,
                38513: 29287,
                38514: 30566,
                38515: 31302,
                38516: 37350,
                38517: 21187,
                38518: 27809,
                38519: 27526,
                38520: 22528,
                38521: 24140,
                38522: 22868,
                38523: 26412,
                38524: 32763,
                38525: 20961,
                38526: 30406,
                38528: 25705,
                38529: 30952,
                38530: 39764,
                38531: 40635,
                38532: 22475,
                38533: 22969,
                38534: 26151,
                38535: 26522,
                38536: 27598,
                38537: 21737,
                38538: 27097,
                38539: 24149,
                38540: 33180,
                38541: 26517,
                38542: 39850,
                38543: 26622,
                38544: 40018,
                38545: 26717,
                38546: 20134,
                38547: 20451,
                38548: 21448,
                38549: 25273,
                38550: 26411,
                38551: 27819,
                38552: 36804,
                38553: 20397,
                38554: 32365,
                38555: 40639,
                38556: 19975,
                38557: 24930,
                38558: 28288,
                38559: 28459,
                38560: 34067,
                38561: 21619,
                38562: 26410,
                38563: 39749,
                38564: 24051,
                38565: 31637,
                38566: 23724,
                38567: 23494,
                38568: 34588,
                38569: 28234,
                38570: 34001,
                38571: 31252,
                38572: 33032,
                38573: 22937,
                38574: 31885,
                38575: 27665,
                38576: 30496,
                38577: 21209,
                38578: 22818,
                38579: 28961,
                38580: 29279,
                38581: 30683,
                38582: 38695,
                38583: 40289,
                38584: 26891,
                38585: 23167,
                38586: 23064,
                38587: 20901,
                38588: 21517,
                38589: 21629,
                38590: 26126,
                38591: 30431,
                38592: 36855,
                38593: 37528,
                38594: 40180,
                38595: 23018,
                38596: 29277,
                38597: 28357,
                38598: 20813,
                38599: 26825,
                38600: 32191,
                38601: 32236,
                38602: 38754,
                38603: 40634,
                38604: 25720,
                38605: 27169,
                38606: 33538,
                38607: 22916,
                38608: 23391,
                38609: 27611,
                38610: 29467,
                38611: 30450,
                38612: 32178,
                38613: 32791,
                38614: 33945,
                38615: 20786,
                38616: 26408,
                38617: 40665,
                38618: 30446,
                38619: 26466,
                38620: 21247,
                38621: 39173,
                38622: 23588,
                38623: 25147,
                38624: 31870,
                38625: 36016,
                38626: 21839,
                38627: 24758,
                38628: 32011,
                38629: 38272,
                38630: 21249,
                38631: 20063,
                38632: 20918,
                38633: 22812,
                38634: 29242,
                38635: 32822,
                38636: 37326,
                38637: 24357,
                38638: 30690,
                38639: 21380,
                38640: 24441,
                38641: 32004,
                38642: 34220,
                38643: 35379,
                38644: 36493,
                38645: 38742,
                38646: 26611,
                38647: 34222,
                38648: 37971,
                38649: 24841,
                38650: 24840,
                38651: 27833,
                38652: 30290,
                38720: 35565,
                38721: 36664,
                38722: 21807,
                38723: 20305,
                38724: 20778,
                38725: 21191,
                38726: 21451,
                38727: 23461,
                38728: 24189,
                38729: 24736,
                38730: 24962,
                38731: 25558,
                38732: 26377,
                38733: 26586,
                38734: 28263,
                38735: 28044,
                38736: 29494,
                38737: 29495,
                38738: 30001,
                38739: 31056,
                38740: 35029,
                38741: 35480,
                38742: 36938,
                38743: 37009,
                38744: 37109,
                38745: 38596,
                38746: 34701,
                38747: 22805,
                38748: 20104,
                38749: 20313,
                38750: 19982,
                38751: 35465,
                38752: 36671,
                38753: 38928,
                38754: 20653,
                38755: 24188,
                38756: 22934,
                38757: 23481,
                38758: 24248,
                38759: 25562,
                38760: 25594,
                38761: 25793,
                38762: 26332,
                38763: 26954,
                38764: 27096,
                38765: 27915,
                38766: 28342,
                38767: 29076,
                38768: 29992,
                38769: 31407,
                38770: 32650,
                38771: 32768,
                38772: 33865,
                38773: 33993,
                38774: 35201,
                38775: 35617,
                38776: 36362,
                38777: 36965,
                38778: 38525,
                38779: 39178,
                38780: 24958,
                38781: 25233,
                38782: 27442,
                38784: 27779,
                38785: 28020,
                38786: 32716,
                38787: 32764,
                38788: 28096,
                38789: 32645,
                38790: 34746,
                38791: 35064,
                38792: 26469,
                38793: 33713,
                38794: 38972,
                38795: 38647,
                38796: 27931,
                38797: 32097,
                38798: 33853,
                38799: 37226,
                38800: 20081,
                38801: 21365,
                38802: 23888,
                38803: 27396,
                38804: 28651,
                38805: 34253,
                38806: 34349,
                38807: 35239,
                38808: 21033,
                38809: 21519,
                38810: 23653,
                38811: 26446,
                38812: 26792,
                38813: 29702,
                38814: 29827,
                38815: 30178,
                38816: 35023,
                38817: 35041,
                38818: 37324,
                38819: 38626,
                38820: 38520,
                38821: 24459,
                38822: 29575,
                38823: 31435,
                38824: 33870,
                38825: 25504,
                38826: 30053,
                38827: 21129,
                38828: 27969,
                38829: 28316,
                38830: 29705,
                38831: 30041,
                38832: 30827,
                38833: 31890,
                38834: 38534,
                38835: 31452,
                38836: 40845,
                38837: 20406,
                38838: 24942,
                38839: 26053,
                38840: 34396,
                38841: 20102,
                38842: 20142,
                38843: 20698,
                38844: 20001,
                38845: 20940,
                38846: 23534,
                38847: 26009,
                38848: 26753,
                38849: 28092,
                38850: 29471,
                38851: 30274,
                38852: 30637,
                38853: 31260,
                38854: 31975,
                38855: 33391,
                38856: 35538,
                38857: 36988,
                38858: 37327,
                38859: 38517,
                38860: 38936,
                38861: 21147,
                38862: 32209,
                38863: 20523,
                38864: 21400,
                38865: 26519,
                38866: 28107,
                38867: 29136,
                38868: 29747,
                38869: 33256,
                38870: 36650,
                38871: 38563,
                38872: 40023,
                38873: 40607,
                38874: 29792,
                38875: 22593,
                38876: 28057,
                38877: 32047,
                38878: 39006,
                38879: 20196,
                38880: 20278,
                38881: 20363,
                38882: 20919,
                38883: 21169,
                38884: 23994,
                38885: 24604,
                38886: 29618,
                38887: 31036,
                38888: 33491,
                38889: 37428,
                38890: 38583,
                38891: 38646,
                38892: 38666,
                38893: 40599,
                38894: 40802,
                38895: 26278,
                38896: 27508,
                38897: 21015,
                38898: 21155,
                38899: 28872,
                38900: 35010,
                38901: 24265,
                38902: 24651,
                38903: 24976,
                38904: 28451,
                38905: 29001,
                38906: 31806,
                38907: 32244,
                38908: 32879,
                38976: 34030,
                38977: 36899,
                38978: 37676,
                38979: 21570,
                38980: 39791,
                38981: 27347,
                38982: 28809,
                38983: 36034,
                38984: 36335,
                38985: 38706,
                38986: 21172,
                38987: 23105,
                38988: 24266,
                38989: 24324,
                38990: 26391,
                38991: 27004,
                38992: 27028,
                38993: 28010,
                38994: 28431,
                38995: 29282,
                38996: 29436,
                38997: 31725,
                38998: 32769,
                38999: 32894,
                39e3: 34635,
                39001: 37070,
                39002: 20845,
                39003: 40595,
                39004: 31108,
                39005: 32907,
                39006: 37682,
                39007: 35542,
                39008: 20525,
                39009: 21644,
                39010: 35441,
                39011: 27498,
                39012: 36036,
                39013: 33031,
                39014: 24785,
                39015: 26528,
                39016: 40434,
                39017: 20121,
                39018: 20120,
                39019: 39952,
                39020: 35435,
                39021: 34241,
                39022: 34152,
                39023: 26880,
                39024: 28286,
                39025: 30871,
                39026: 33109,
                39071: 24332,
                39072: 19984,
                39073: 19989,
                39074: 20010,
                39075: 20017,
                39076: 20022,
                39077: 20028,
                39078: 20031,
                39079: 20034,
                39080: 20054,
                39081: 20056,
                39082: 20098,
                39083: 20101,
                39084: 35947,
                39085: 20106,
                39086: 33298,
                39087: 24333,
                39088: 20110,
                39089: 20126,
                39090: 20127,
                39091: 20128,
                39092: 20130,
                39093: 20144,
                39094: 20147,
                39095: 20150,
                39096: 20174,
                39097: 20173,
                39098: 20164,
                39099: 20166,
                39100: 20162,
                39101: 20183,
                39102: 20190,
                39103: 20205,
                39104: 20191,
                39105: 20215,
                39106: 20233,
                39107: 20314,
                39108: 20272,
                39109: 20315,
                39110: 20317,
                39111: 20311,
                39112: 20295,
                39113: 20342,
                39114: 20360,
                39115: 20367,
                39116: 20376,
                39117: 20347,
                39118: 20329,
                39119: 20336,
                39120: 20369,
                39121: 20335,
                39122: 20358,
                39123: 20374,
                39124: 20760,
                39125: 20436,
                39126: 20447,
                39127: 20430,
                39128: 20440,
                39129: 20443,
                39130: 20433,
                39131: 20442,
                39132: 20432,
                39133: 20452,
                39134: 20453,
                39135: 20506,
                39136: 20520,
                39137: 20500,
                39138: 20522,
                39139: 20517,
                39140: 20485,
                39141: 20252,
                39142: 20470,
                39143: 20513,
                39144: 20521,
                39145: 20524,
                39146: 20478,
                39147: 20463,
                39148: 20497,
                39149: 20486,
                39150: 20547,
                39151: 20551,
                39152: 26371,
                39153: 20565,
                39154: 20560,
                39155: 20552,
                39156: 20570,
                39157: 20566,
                39158: 20588,
                39159: 20600,
                39160: 20608,
                39161: 20634,
                39162: 20613,
                39163: 20660,
                39164: 20658,
                39232: 20681,
                39233: 20682,
                39234: 20659,
                39235: 20674,
                39236: 20694,
                39237: 20702,
                39238: 20709,
                39239: 20717,
                39240: 20707,
                39241: 20718,
                39242: 20729,
                39243: 20725,
                39244: 20745,
                39245: 20737,
                39246: 20738,
                39247: 20758,
                39248: 20757,
                39249: 20756,
                39250: 20762,
                39251: 20769,
                39252: 20794,
                39253: 20791,
                39254: 20796,
                39255: 20795,
                39256: 20799,
                39257: 20800,
                39258: 20818,
                39259: 20812,
                39260: 20820,
                39261: 20834,
                39262: 31480,
                39263: 20841,
                39264: 20842,
                39265: 20846,
                39266: 20864,
                39267: 20866,
                39268: 22232,
                39269: 20876,
                39270: 20873,
                39271: 20879,
                39272: 20881,
                39273: 20883,
                39274: 20885,
                39275: 20886,
                39276: 20900,
                39277: 20902,
                39278: 20898,
                39279: 20905,
                39280: 20906,
                39281: 20907,
                39282: 20915,
                39283: 20913,
                39284: 20914,
                39285: 20912,
                39286: 20917,
                39287: 20925,
                39288: 20933,
                39289: 20937,
                39290: 20955,
                39291: 20960,
                39292: 34389,
                39293: 20969,
                39294: 20973,
                39296: 20976,
                39297: 20981,
                39298: 20990,
                39299: 20996,
                39300: 21003,
                39301: 21012,
                39302: 21006,
                39303: 21031,
                39304: 21034,
                39305: 21038,
                39306: 21043,
                39307: 21049,
                39308: 21071,
                39309: 21060,
                39310: 21067,
                39311: 21068,
                39312: 21086,
                39313: 21076,
                39314: 21098,
                39315: 21108,
                39316: 21097,
                39317: 21107,
                39318: 21119,
                39319: 21117,
                39320: 21133,
                39321: 21140,
                39322: 21138,
                39323: 21105,
                39324: 21128,
                39325: 21137,
                39326: 36776,
                39327: 36775,
                39328: 21164,
                39329: 21165,
                39330: 21180,
                39331: 21173,
                39332: 21185,
                39333: 21197,
                39334: 21207,
                39335: 21214,
                39336: 21219,
                39337: 21222,
                39338: 39149,
                39339: 21216,
                39340: 21235,
                39341: 21237,
                39342: 21240,
                39343: 21241,
                39344: 21254,
                39345: 21256,
                39346: 30008,
                39347: 21261,
                39348: 21264,
                39349: 21263,
                39350: 21269,
                39351: 21274,
                39352: 21283,
                39353: 21295,
                39354: 21297,
                39355: 21299,
                39356: 21304,
                39357: 21312,
                39358: 21318,
                39359: 21317,
                39360: 19991,
                39361: 21321,
                39362: 21325,
                39363: 20950,
                39364: 21342,
                39365: 21353,
                39366: 21358,
                39367: 22808,
                39368: 21371,
                39369: 21367,
                39370: 21378,
                39371: 21398,
                39372: 21408,
                39373: 21414,
                39374: 21413,
                39375: 21422,
                39376: 21424,
                39377: 21430,
                39378: 21443,
                39379: 31762,
                39380: 38617,
                39381: 21471,
                39382: 26364,
                39383: 29166,
                39384: 21486,
                39385: 21480,
                39386: 21485,
                39387: 21498,
                39388: 21505,
                39389: 21565,
                39390: 21568,
                39391: 21548,
                39392: 21549,
                39393: 21564,
                39394: 21550,
                39395: 21558,
                39396: 21545,
                39397: 21533,
                39398: 21582,
                39399: 21647,
                39400: 21621,
                39401: 21646,
                39402: 21599,
                39403: 21617,
                39404: 21623,
                39405: 21616,
                39406: 21650,
                39407: 21627,
                39408: 21632,
                39409: 21622,
                39410: 21636,
                39411: 21648,
                39412: 21638,
                39413: 21703,
                39414: 21666,
                39415: 21688,
                39416: 21669,
                39417: 21676,
                39418: 21700,
                39419: 21704,
                39420: 21672,
                39488: 21675,
                39489: 21698,
                39490: 21668,
                39491: 21694,
                39492: 21692,
                39493: 21720,
                39494: 21733,
                39495: 21734,
                39496: 21775,
                39497: 21780,
                39498: 21757,
                39499: 21742,
                39500: 21741,
                39501: 21754,
                39502: 21730,
                39503: 21817,
                39504: 21824,
                39505: 21859,
                39506: 21836,
                39507: 21806,
                39508: 21852,
                39509: 21829,
                39510: 21846,
                39511: 21847,
                39512: 21816,
                39513: 21811,
                39514: 21853,
                39515: 21913,
                39516: 21888,
                39517: 21679,
                39518: 21898,
                39519: 21919,
                39520: 21883,
                39521: 21886,
                39522: 21912,
                39523: 21918,
                39524: 21934,
                39525: 21884,
                39526: 21891,
                39527: 21929,
                39528: 21895,
                39529: 21928,
                39530: 21978,
                39531: 21957,
                39532: 21983,
                39533: 21956,
                39534: 21980,
                39535: 21988,
                39536: 21972,
                39537: 22036,
                39538: 22007,
                39539: 22038,
                39540: 22014,
                39541: 22013,
                39542: 22043,
                39543: 22009,
                39544: 22094,
                39545: 22096,
                39546: 29151,
                39547: 22068,
                39548: 22070,
                39549: 22066,
                39550: 22072,
                39552: 22123,
                39553: 22116,
                39554: 22063,
                39555: 22124,
                39556: 22122,
                39557: 22150,
                39558: 22144,
                39559: 22154,
                39560: 22176,
                39561: 22164,
                39562: 22159,
                39563: 22181,
                39564: 22190,
                39565: 22198,
                39566: 22196,
                39567: 22210,
                39568: 22204,
                39569: 22209,
                39570: 22211,
                39571: 22208,
                39572: 22216,
                39573: 22222,
                39574: 22225,
                39575: 22227,
                39576: 22231,
                39577: 22254,
                39578: 22265,
                39579: 22272,
                39580: 22271,
                39581: 22276,
                39582: 22281,
                39583: 22280,
                39584: 22283,
                39585: 22285,
                39586: 22291,
                39587: 22296,
                39588: 22294,
                39589: 21959,
                39590: 22300,
                39591: 22310,
                39592: 22327,
                39593: 22328,
                39594: 22350,
                39595: 22331,
                39596: 22336,
                39597: 22351,
                39598: 22377,
                39599: 22464,
                39600: 22408,
                39601: 22369,
                39602: 22399,
                39603: 22409,
                39604: 22419,
                39605: 22432,
                39606: 22451,
                39607: 22436,
                39608: 22442,
                39609: 22448,
                39610: 22467,
                39611: 22470,
                39612: 22484,
                39613: 22482,
                39614: 22483,
                39615: 22538,
                39616: 22486,
                39617: 22499,
                39618: 22539,
                39619: 22553,
                39620: 22557,
                39621: 22642,
                39622: 22561,
                39623: 22626,
                39624: 22603,
                39625: 22640,
                39626: 27584,
                39627: 22610,
                39628: 22589,
                39629: 22649,
                39630: 22661,
                39631: 22713,
                39632: 22687,
                39633: 22699,
                39634: 22714,
                39635: 22750,
                39636: 22715,
                39637: 22712,
                39638: 22702,
                39639: 22725,
                39640: 22739,
                39641: 22737,
                39642: 22743,
                39643: 22745,
                39644: 22744,
                39645: 22757,
                39646: 22748,
                39647: 22756,
                39648: 22751,
                39649: 22767,
                39650: 22778,
                39651: 22777,
                39652: 22779,
                39653: 22780,
                39654: 22781,
                39655: 22786,
                39656: 22794,
                39657: 22800,
                39658: 22811,
                39659: 26790,
                39660: 22821,
                39661: 22828,
                39662: 22829,
                39663: 22834,
                39664: 22840,
                39665: 22846,
                39666: 31442,
                39667: 22869,
                39668: 22864,
                39669: 22862,
                39670: 22874,
                39671: 22872,
                39672: 22882,
                39673: 22880,
                39674: 22887,
                39675: 22892,
                39676: 22889,
                39744: 22904,
                39745: 22913,
                39746: 22941,
                39747: 20318,
                39748: 20395,
                39749: 22947,
                39750: 22962,
                39751: 22982,
                39752: 23016,
                39753: 23004,
                39754: 22925,
                39755: 23001,
                39756: 23002,
                39757: 23077,
                39758: 23071,
                39759: 23057,
                39760: 23068,
                39761: 23049,
                39762: 23066,
                39763: 23104,
                39764: 23148,
                39765: 23113,
                39766: 23093,
                39767: 23094,
                39768: 23138,
                39769: 23146,
                39770: 23194,
                39771: 23228,
                39772: 23230,
                39773: 23243,
                39774: 23234,
                39775: 23229,
                39776: 23267,
                39777: 23255,
                39778: 23270,
                39779: 23273,
                39780: 23254,
                39781: 23290,
                39782: 23291,
                39783: 23308,
                39784: 23307,
                39785: 23318,
                39786: 23346,
                39787: 23248,
                39788: 23338,
                39789: 23350,
                39790: 23358,
                39791: 23363,
                39792: 23365,
                39793: 23360,
                39794: 23377,
                39795: 23381,
                39796: 23386,
                39797: 23387,
                39798: 23397,
                39799: 23401,
                39800: 23408,
                39801: 23411,
                39802: 23413,
                39803: 23416,
                39804: 25992,
                39805: 23418,
                39806: 23424,
                39808: 23427,
                39809: 23462,
                39810: 23480,
                39811: 23491,
                39812: 23495,
                39813: 23497,
                39814: 23508,
                39815: 23504,
                39816: 23524,
                39817: 23526,
                39818: 23522,
                39819: 23518,
                39820: 23525,
                39821: 23531,
                39822: 23536,
                39823: 23542,
                39824: 23539,
                39825: 23557,
                39826: 23559,
                39827: 23560,
                39828: 23565,
                39829: 23571,
                39830: 23584,
                39831: 23586,
                39832: 23592,
                39833: 23608,
                39834: 23609,
                39835: 23617,
                39836: 23622,
                39837: 23630,
                39838: 23635,
                39839: 23632,
                39840: 23631,
                39841: 23409,
                39842: 23660,
                39843: 23662,
                39844: 20066,
                39845: 23670,
                39846: 23673,
                39847: 23692,
                39848: 23697,
                39849: 23700,
                39850: 22939,
                39851: 23723,
                39852: 23739,
                39853: 23734,
                39854: 23740,
                39855: 23735,
                39856: 23749,
                39857: 23742,
                39858: 23751,
                39859: 23769,
                39860: 23785,
                39861: 23805,
                39862: 23802,
                39863: 23789,
                39864: 23948,
                39865: 23786,
                39866: 23819,
                39867: 23829,
                39868: 23831,
                39869: 23900,
                39870: 23839,
                39871: 23835,
                39872: 23825,
                39873: 23828,
                39874: 23842,
                39875: 23834,
                39876: 23833,
                39877: 23832,
                39878: 23884,
                39879: 23890,
                39880: 23886,
                39881: 23883,
                39882: 23916,
                39883: 23923,
                39884: 23926,
                39885: 23943,
                39886: 23940,
                39887: 23938,
                39888: 23970,
                39889: 23965,
                39890: 23980,
                39891: 23982,
                39892: 23997,
                39893: 23952,
                39894: 23991,
                39895: 23996,
                39896: 24009,
                39897: 24013,
                39898: 24019,
                39899: 24018,
                39900: 24022,
                39901: 24027,
                39902: 24043,
                39903: 24050,
                39904: 24053,
                39905: 24075,
                39906: 24090,
                39907: 24089,
                39908: 24081,
                39909: 24091,
                39910: 24118,
                39911: 24119,
                39912: 24132,
                39913: 24131,
                39914: 24128,
                39915: 24142,
                39916: 24151,
                39917: 24148,
                39918: 24159,
                39919: 24162,
                39920: 24164,
                39921: 24135,
                39922: 24181,
                39923: 24182,
                39924: 24186,
                39925: 40636,
                39926: 24191,
                39927: 24224,
                39928: 24257,
                39929: 24258,
                39930: 24264,
                39931: 24272,
                39932: 24271,
                4e4: 24278,
                40001: 24291,
                40002: 24285,
                40003: 24282,
                40004: 24283,
                40005: 24290,
                40006: 24289,
                40007: 24296,
                40008: 24297,
                40009: 24300,
                40010: 24305,
                40011: 24307,
                40012: 24304,
                40013: 24308,
                40014: 24312,
                40015: 24318,
                40016: 24323,
                40017: 24329,
                40018: 24413,
                40019: 24412,
                40020: 24331,
                40021: 24337,
                40022: 24342,
                40023: 24361,
                40024: 24365,
                40025: 24376,
                40026: 24385,
                40027: 24392,
                40028: 24396,
                40029: 24398,
                40030: 24367,
                40031: 24401,
                40032: 24406,
                40033: 24407,
                40034: 24409,
                40035: 24417,
                40036: 24429,
                40037: 24435,
                40038: 24439,
                40039: 24451,
                40040: 24450,
                40041: 24447,
                40042: 24458,
                40043: 24456,
                40044: 24465,
                40045: 24455,
                40046: 24478,
                40047: 24473,
                40048: 24472,
                40049: 24480,
                40050: 24488,
                40051: 24493,
                40052: 24508,
                40053: 24534,
                40054: 24571,
                40055: 24548,
                40056: 24568,
                40057: 24561,
                40058: 24541,
                40059: 24755,
                40060: 24575,
                40061: 24609,
                40062: 24672,
                40064: 24601,
                40065: 24592,
                40066: 24617,
                40067: 24590,
                40068: 24625,
                40069: 24603,
                40070: 24597,
                40071: 24619,
                40072: 24614,
                40073: 24591,
                40074: 24634,
                40075: 24666,
                40076: 24641,
                40077: 24682,
                40078: 24695,
                40079: 24671,
                40080: 24650,
                40081: 24646,
                40082: 24653,
                40083: 24675,
                40084: 24643,
                40085: 24676,
                40086: 24642,
                40087: 24684,
                40088: 24683,
                40089: 24665,
                40090: 24705,
                40091: 24717,
                40092: 24807,
                40093: 24707,
                40094: 24730,
                40095: 24708,
                40096: 24731,
                40097: 24726,
                40098: 24727,
                40099: 24722,
                40100: 24743,
                40101: 24715,
                40102: 24801,
                40103: 24760,
                40104: 24800,
                40105: 24787,
                40106: 24756,
                40107: 24560,
                40108: 24765,
                40109: 24774,
                40110: 24757,
                40111: 24792,
                40112: 24909,
                40113: 24853,
                40114: 24838,
                40115: 24822,
                40116: 24823,
                40117: 24832,
                40118: 24820,
                40119: 24826,
                40120: 24835,
                40121: 24865,
                40122: 24827,
                40123: 24817,
                40124: 24845,
                40125: 24846,
                40126: 24903,
                40127: 24894,
                40128: 24872,
                40129: 24871,
                40130: 24906,
                40131: 24895,
                40132: 24892,
                40133: 24876,
                40134: 24884,
                40135: 24893,
                40136: 24898,
                40137: 24900,
                40138: 24947,
                40139: 24951,
                40140: 24920,
                40141: 24921,
                40142: 24922,
                40143: 24939,
                40144: 24948,
                40145: 24943,
                40146: 24933,
                40147: 24945,
                40148: 24927,
                40149: 24925,
                40150: 24915,
                40151: 24949,
                40152: 24985,
                40153: 24982,
                40154: 24967,
                40155: 25004,
                40156: 24980,
                40157: 24986,
                40158: 24970,
                40159: 24977,
                40160: 25003,
                40161: 25006,
                40162: 25036,
                40163: 25034,
                40164: 25033,
                40165: 25079,
                40166: 25032,
                40167: 25027,
                40168: 25030,
                40169: 25018,
                40170: 25035,
                40171: 32633,
                40172: 25037,
                40173: 25062,
                40174: 25059,
                40175: 25078,
                40176: 25082,
                40177: 25076,
                40178: 25087,
                40179: 25085,
                40180: 25084,
                40181: 25086,
                40182: 25088,
                40183: 25096,
                40184: 25097,
                40185: 25101,
                40186: 25100,
                40187: 25108,
                40188: 25115,
                40256: 25118,
                40257: 25121,
                40258: 25130,
                40259: 25134,
                40260: 25136,
                40261: 25138,
                40262: 25139,
                40263: 25153,
                40264: 25166,
                40265: 25182,
                40266: 25187,
                40267: 25179,
                40268: 25184,
                40269: 25192,
                40270: 25212,
                40271: 25218,
                40272: 25225,
                40273: 25214,
                40274: 25234,
                40275: 25235,
                40276: 25238,
                40277: 25300,
                40278: 25219,
                40279: 25236,
                40280: 25303,
                40281: 25297,
                40282: 25275,
                40283: 25295,
                40284: 25343,
                40285: 25286,
                40286: 25812,
                40287: 25288,
                40288: 25308,
                40289: 25292,
                40290: 25290,
                40291: 25282,
                40292: 25287,
                40293: 25243,
                40294: 25289,
                40295: 25356,
                40296: 25326,
                40297: 25329,
                40298: 25383,
                40299: 25346,
                40300: 25352,
                40301: 25327,
                40302: 25333,
                40303: 25424,
                40304: 25406,
                40305: 25421,
                40306: 25628,
                40307: 25423,
                40308: 25494,
                40309: 25486,
                40310: 25472,
                40311: 25515,
                40312: 25462,
                40313: 25507,
                40314: 25487,
                40315: 25481,
                40316: 25503,
                40317: 25525,
                40318: 25451,
                40320: 25449,
                40321: 25534,
                40322: 25577,
                40323: 25536,
                40324: 25542,
                40325: 25571,
                40326: 25545,
                40327: 25554,
                40328: 25590,
                40329: 25540,
                40330: 25622,
                40331: 25652,
                40332: 25606,
                40333: 25619,
                40334: 25638,
                40335: 25654,
                40336: 25885,
                40337: 25623,
                40338: 25640,
                40339: 25615,
                40340: 25703,
                40341: 25711,
                40342: 25718,
                40343: 25678,
                40344: 25898,
                40345: 25749,
                40346: 25747,
                40347: 25765,
                40348: 25769,
                40349: 25736,
                40350: 25788,
                40351: 25818,
                40352: 25810,
                40353: 25797,
                40354: 25799,
                40355: 25787,
                40356: 25816,
                40357: 25794,
                40358: 25841,
                40359: 25831,
                40360: 33289,
                40361: 25824,
                40362: 25825,
                40363: 25260,
                40364: 25827,
                40365: 25839,
                40366: 25900,
                40367: 25846,
                40368: 25844,
                40369: 25842,
                40370: 25850,
                40371: 25856,
                40372: 25853,
                40373: 25880,
                40374: 25884,
                40375: 25861,
                40376: 25892,
                40377: 25891,
                40378: 25899,
                40379: 25908,
                40380: 25909,
                40381: 25911,
                40382: 25910,
                40383: 25912,
                40384: 30027,
                40385: 25928,
                40386: 25942,
                40387: 25941,
                40388: 25933,
                40389: 25944,
                40390: 25950,
                40391: 25949,
                40392: 25970,
                40393: 25976,
                40394: 25986,
                40395: 25987,
                40396: 35722,
                40397: 26011,
                40398: 26015,
                40399: 26027,
                40400: 26039,
                40401: 26051,
                40402: 26054,
                40403: 26049,
                40404: 26052,
                40405: 26060,
                40406: 26066,
                40407: 26075,
                40408: 26073,
                40409: 26080,
                40410: 26081,
                40411: 26097,
                40412: 26482,
                40413: 26122,
                40414: 26115,
                40415: 26107,
                40416: 26483,
                40417: 26165,
                40418: 26166,
                40419: 26164,
                40420: 26140,
                40421: 26191,
                40422: 26180,
                40423: 26185,
                40424: 26177,
                40425: 26206,
                40426: 26205,
                40427: 26212,
                40428: 26215,
                40429: 26216,
                40430: 26207,
                40431: 26210,
                40432: 26224,
                40433: 26243,
                40434: 26248,
                40435: 26254,
                40436: 26249,
                40437: 26244,
                40438: 26264,
                40439: 26269,
                40440: 26305,
                40441: 26297,
                40442: 26313,
                40443: 26302,
                40444: 26300,
                40512: 26308,
                40513: 26296,
                40514: 26326,
                40515: 26330,
                40516: 26336,
                40517: 26175,
                40518: 26342,
                40519: 26345,
                40520: 26352,
                40521: 26357,
                40522: 26359,
                40523: 26383,
                40524: 26390,
                40525: 26398,
                40526: 26406,
                40527: 26407,
                40528: 38712,
                40529: 26414,
                40530: 26431,
                40531: 26422,
                40532: 26433,
                40533: 26424,
                40534: 26423,
                40535: 26438,
                40536: 26462,
                40537: 26464,
                40538: 26457,
                40539: 26467,
                40540: 26468,
                40541: 26505,
                40542: 26480,
                40543: 26537,
                40544: 26492,
                40545: 26474,
                40546: 26508,
                40547: 26507,
                40548: 26534,
                40549: 26529,
                40550: 26501,
                40551: 26551,
                40552: 26607,
                40553: 26548,
                40554: 26604,
                40555: 26547,
                40556: 26601,
                40557: 26552,
                40558: 26596,
                40559: 26590,
                40560: 26589,
                40561: 26594,
                40562: 26606,
                40563: 26553,
                40564: 26574,
                40565: 26566,
                40566: 26599,
                40567: 27292,
                40568: 26654,
                40569: 26694,
                40570: 26665,
                40571: 26688,
                40572: 26701,
                40573: 26674,
                40574: 26702,
                40576: 26803,
                40577: 26667,
                40578: 26713,
                40579: 26723,
                40580: 26743,
                40581: 26751,
                40582: 26783,
                40583: 26767,
                40584: 26797,
                40585: 26772,
                40586: 26781,
                40587: 26779,
                40588: 26755,
                40589: 27310,
                40590: 26809,
                40591: 26740,
                40592: 26805,
                40593: 26784,
                40594: 26810,
                40595: 26895,
                40596: 26765,
                40597: 26750,
                40598: 26881,
                40599: 26826,
                40600: 26888,
                40601: 26840,
                40602: 26914,
                40603: 26918,
                40604: 26849,
                40605: 26892,
                40606: 26829,
                40607: 26836,
                40608: 26855,
                40609: 26837,
                40610: 26934,
                40611: 26898,
                40612: 26884,
                40613: 26839,
                40614: 26851,
                40615: 26917,
                40616: 26873,
                40617: 26848,
                40618: 26863,
                40619: 26920,
                40620: 26922,
                40621: 26906,
                40622: 26915,
                40623: 26913,
                40624: 26822,
                40625: 27001,
                40626: 26999,
                40627: 26972,
                40628: 27e3,
                40629: 26987,
                40630: 26964,
                40631: 27006,
                40632: 26990,
                40633: 26937,
                40634: 26996,
                40635: 26941,
                40636: 26969,
                40637: 26928,
                40638: 26977,
                40639: 26974,
                40640: 26973,
                40641: 27009,
                40642: 26986,
                40643: 27058,
                40644: 27054,
                40645: 27088,
                40646: 27071,
                40647: 27073,
                40648: 27091,
                40649: 27070,
                40650: 27086,
                40651: 23528,
                40652: 27082,
                40653: 27101,
                40654: 27067,
                40655: 27075,
                40656: 27047,
                40657: 27182,
                40658: 27025,
                40659: 27040,
                40660: 27036,
                40661: 27029,
                40662: 27060,
                40663: 27102,
                40664: 27112,
                40665: 27138,
                40666: 27163,
                40667: 27135,
                40668: 27402,
                40669: 27129,
                40670: 27122,
                40671: 27111,
                40672: 27141,
                40673: 27057,
                40674: 27166,
                40675: 27117,
                40676: 27156,
                40677: 27115,
                40678: 27146,
                40679: 27154,
                40680: 27329,
                40681: 27171,
                40682: 27155,
                40683: 27204,
                40684: 27148,
                40685: 27250,
                40686: 27190,
                40687: 27256,
                40688: 27207,
                40689: 27234,
                40690: 27225,
                40691: 27238,
                40692: 27208,
                40693: 27192,
                40694: 27170,
                40695: 27280,
                40696: 27277,
                40697: 27296,
                40698: 27268,
                40699: 27298,
                40700: 27299,
                40768: 27287,
                40769: 34327,
                40770: 27323,
                40771: 27331,
                40772: 27330,
                40773: 27320,
                40774: 27315,
                40775: 27308,
                40776: 27358,
                40777: 27345,
                40778: 27359,
                40779: 27306,
                40780: 27354,
                40781: 27370,
                40782: 27387,
                40783: 27397,
                40784: 34326,
                40785: 27386,
                40786: 27410,
                40787: 27414,
                40788: 39729,
                40789: 27423,
                40790: 27448,
                40791: 27447,
                40792: 30428,
                40793: 27449,
                40794: 39150,
                40795: 27463,
                40796: 27459,
                40797: 27465,
                40798: 27472,
                40799: 27481,
                40800: 27476,
                40801: 27483,
                40802: 27487,
                40803: 27489,
                40804: 27512,
                40805: 27513,
                40806: 27519,
                40807: 27520,
                40808: 27524,
                40809: 27523,
                40810: 27533,
                40811: 27544,
                40812: 27541,
                40813: 27550,
                40814: 27556,
                40815: 27562,
                40816: 27563,
                40817: 27567,
                40818: 27570,
                40819: 27569,
                40820: 27571,
                40821: 27575,
                40822: 27580,
                40823: 27590,
                40824: 27595,
                40825: 27603,
                40826: 27615,
                40827: 27628,
                40828: 27627,
                40829: 27635,
                40830: 27631,
                40832: 40638,
                40833: 27656,
                40834: 27667,
                40835: 27668,
                40836: 27675,
                40837: 27684,
                40838: 27683,
                40839: 27742,
                40840: 27733,
                40841: 27746,
                40842: 27754,
                40843: 27778,
                40844: 27789,
                40845: 27802,
                40846: 27777,
                40847: 27803,
                40848: 27774,
                40849: 27752,
                40850: 27763,
                40851: 27794,
                40852: 27792,
                40853: 27844,
                40854: 27889,
                40855: 27859,
                40856: 27837,
                40857: 27863,
                40858: 27845,
                40859: 27869,
                40860: 27822,
                40861: 27825,
                40862: 27838,
                40863: 27834,
                40864: 27867,
                40865: 27887,
                40866: 27865,
                40867: 27882,
                40868: 27935,
                40869: 34893,
                40870: 27958,
                40871: 27947,
                40872: 27965,
                40873: 27960,
                40874: 27929,
                40875: 27957,
                40876: 27955,
                40877: 27922,
                40878: 27916,
                40879: 28003,
                40880: 28051,
                40881: 28004,
                40882: 27994,
                40883: 28025,
                40884: 27993,
                40885: 28046,
                40886: 28053,
                40887: 28644,
                40888: 28037,
                40889: 28153,
                40890: 28181,
                40891: 28170,
                40892: 28085,
                40893: 28103,
                40894: 28134,
                40895: 28088,
                40896: 28102,
                40897: 28140,
                40898: 28126,
                40899: 28108,
                40900: 28136,
                40901: 28114,
                40902: 28101,
                40903: 28154,
                40904: 28121,
                40905: 28132,
                40906: 28117,
                40907: 28138,
                40908: 28142,
                40909: 28205,
                40910: 28270,
                40911: 28206,
                40912: 28185,
                40913: 28274,
                40914: 28255,
                40915: 28222,
                40916: 28195,
                40917: 28267,
                40918: 28203,
                40919: 28278,
                40920: 28237,
                40921: 28191,
                40922: 28227,
                40923: 28218,
                40924: 28238,
                40925: 28196,
                40926: 28415,
                40927: 28189,
                40928: 28216,
                40929: 28290,
                40930: 28330,
                40931: 28312,
                40932: 28361,
                40933: 28343,
                40934: 28371,
                40935: 28349,
                40936: 28335,
                40937: 28356,
                40938: 28338,
                40939: 28372,
                40940: 28373,
                40941: 28303,
                40942: 28325,
                40943: 28354,
                40944: 28319,
                40945: 28481,
                40946: 28433,
                40947: 28748,
                40948: 28396,
                40949: 28408,
                40950: 28414,
                40951: 28479,
                40952: 28402,
                40953: 28465,
                40954: 28399,
                40955: 28466,
                40956: 28364,
                161: 65377,
                162: 65378,
                163: 65379,
                164: 65380,
                165: 65381,
                166: 65382,
                167: 65383,
                168: 65384,
                169: 65385,
                170: 65386,
                171: 65387,
                172: 65388,
                173: 65389,
                174: 65390,
                175: 65391,
                176: 65392,
                177: 65393,
                178: 65394,
                179: 65395,
                180: 65396,
                181: 65397,
                182: 65398,
                183: 65399,
                184: 65400,
                185: 65401,
                186: 65402,
                187: 65403,
                188: 65404,
                189: 65405,
                190: 65406,
                191: 65407,
                192: 65408,
                193: 65409,
                194: 65410,
                195: 65411,
                196: 65412,
                197: 65413,
                198: 65414,
                199: 65415,
                200: 65416,
                201: 65417,
                202: 65418,
                203: 65419,
                204: 65420,
                205: 65421,
                206: 65422,
                207: 65423,
                208: 65424,
                209: 65425,
                210: 65426,
                211: 65427,
                212: 65428,
                213: 65429,
                214: 65430,
                215: 65431,
                216: 65432,
                217: 65433,
                218: 65434,
                219: 65435,
                220: 65436,
                221: 65437,
                222: 65438,
                223: 65439,
                57408: 28478,
                57409: 28435,
                57410: 28407,
                57411: 28550,
                57412: 28538,
                57413: 28536,
                57414: 28545,
                57415: 28544,
                57416: 28527,
                57417: 28507,
                57418: 28659,
                57419: 28525,
                57420: 28546,
                57421: 28540,
                57422: 28504,
                57423: 28558,
                57424: 28561,
                57425: 28610,
                57426: 28518,
                57427: 28595,
                57428: 28579,
                57429: 28577,
                57430: 28580,
                57431: 28601,
                57432: 28614,
                57433: 28586,
                57434: 28639,
                57435: 28629,
                57436: 28652,
                57437: 28628,
                57438: 28632,
                57439: 28657,
                57440: 28654,
                57441: 28635,
                57442: 28681,
                57443: 28683,
                57444: 28666,
                57445: 28689,
                57446: 28673,
                57447: 28687,
                57448: 28670,
                57449: 28699,
                57450: 28698,
                57451: 28532,
                57452: 28701,
                57453: 28696,
                57454: 28703,
                57455: 28720,
                57456: 28734,
                57457: 28722,
                57458: 28753,
                57459: 28771,
                57460: 28825,
                57461: 28818,
                57462: 28847,
                57463: 28913,
                57464: 28844,
                57465: 28856,
                57466: 28851,
                57467: 28846,
                57468: 28895,
                57469: 28875,
                57470: 28893,
                57472: 28889,
                57473: 28937,
                57474: 28925,
                57475: 28956,
                57476: 28953,
                57477: 29029,
                57478: 29013,
                57479: 29064,
                57480: 29030,
                57481: 29026,
                57482: 29004,
                57483: 29014,
                57484: 29036,
                57485: 29071,
                57486: 29179,
                57487: 29060,
                57488: 29077,
                57489: 29096,
                57490: 29100,
                57491: 29143,
                57492: 29113,
                57493: 29118,
                57494: 29138,
                57495: 29129,
                57496: 29140,
                57497: 29134,
                57498: 29152,
                57499: 29164,
                57500: 29159,
                57501: 29173,
                57502: 29180,
                57503: 29177,
                57504: 29183,
                57505: 29197,
                57506: 29200,
                57507: 29211,
                57508: 29224,
                57509: 29229,
                57510: 29228,
                57511: 29232,
                57512: 29234,
                57513: 29243,
                57514: 29244,
                57515: 29247,
                57516: 29248,
                57517: 29254,
                57518: 29259,
                57519: 29272,
                57520: 29300,
                57521: 29310,
                57522: 29314,
                57523: 29313,
                57524: 29319,
                57525: 29330,
                57526: 29334,
                57527: 29346,
                57528: 29351,
                57529: 29369,
                57530: 29362,
                57531: 29379,
                57532: 29382,
                57533: 29380,
                57534: 29390,
                57535: 29394,
                57536: 29410,
                57537: 29408,
                57538: 29409,
                57539: 29433,
                57540: 29431,
                57541: 20495,
                57542: 29463,
                57543: 29450,
                57544: 29468,
                57545: 29462,
                57546: 29469,
                57547: 29492,
                57548: 29487,
                57549: 29481,
                57550: 29477,
                57551: 29502,
                57552: 29518,
                57553: 29519,
                57554: 40664,
                57555: 29527,
                57556: 29546,
                57557: 29544,
                57558: 29552,
                57559: 29560,
                57560: 29557,
                57561: 29563,
                57562: 29562,
                57563: 29640,
                57564: 29619,
                57565: 29646,
                57566: 29627,
                57567: 29632,
                57568: 29669,
                57569: 29678,
                57570: 29662,
                57571: 29858,
                57572: 29701,
                57573: 29807,
                57574: 29733,
                57575: 29688,
                57576: 29746,
                57577: 29754,
                57578: 29781,
                57579: 29759,
                57580: 29791,
                57581: 29785,
                57582: 29761,
                57583: 29788,
                57584: 29801,
                57585: 29808,
                57586: 29795,
                57587: 29802,
                57588: 29814,
                57589: 29822,
                57590: 29835,
                57591: 29854,
                57592: 29863,
                57593: 29898,
                57594: 29903,
                57595: 29908,
                57596: 29681,
                57664: 29920,
                57665: 29923,
                57666: 29927,
                57667: 29929,
                57668: 29934,
                57669: 29938,
                57670: 29936,
                57671: 29937,
                57672: 29944,
                57673: 29943,
                57674: 29956,
                57675: 29955,
                57676: 29957,
                57677: 29964,
                57678: 29966,
                57679: 29965,
                57680: 29973,
                57681: 29971,
                57682: 29982,
                57683: 29990,
                57684: 29996,
                57685: 30012,
                57686: 30020,
                57687: 30029,
                57688: 30026,
                57689: 30025,
                57690: 30043,
                57691: 30022,
                57692: 30042,
                57693: 30057,
                57694: 30052,
                57695: 30055,
                57696: 30059,
                57697: 30061,
                57698: 30072,
                57699: 30070,
                57700: 30086,
                57701: 30087,
                57702: 30068,
                57703: 30090,
                57704: 30089,
                57705: 30082,
                57706: 30100,
                57707: 30106,
                57708: 30109,
                57709: 30117,
                57710: 30115,
                57711: 30146,
                57712: 30131,
                57713: 30147,
                57714: 30133,
                57715: 30141,
                57716: 30136,
                57717: 30140,
                57718: 30129,
                57719: 30157,
                57720: 30154,
                57721: 30162,
                57722: 30169,
                57723: 30179,
                57724: 30174,
                57725: 30206,
                57726: 30207,
                57728: 30204,
                57729: 30209,
                57730: 30192,
                57731: 30202,
                57732: 30194,
                57733: 30195,
                57734: 30219,
                57735: 30221,
                57736: 30217,
                57737: 30239,
                57738: 30247,
                57739: 30240,
                57740: 30241,
                57741: 30242,
                57742: 30244,
                57743: 30260,
                57744: 30256,
                57745: 30267,
                57746: 30279,
                57747: 30280,
                57748: 30278,
                57749: 30300,
                57750: 30296,
                57751: 30305,
                57752: 30306,
                57753: 30312,
                57754: 30313,
                57755: 30314,
                57756: 30311,
                57757: 30316,
                57758: 30320,
                57759: 30322,
                57760: 30326,
                57761: 30328,
                57762: 30332,
                57763: 30336,
                57764: 30339,
                57765: 30344,
                57766: 30347,
                57767: 30350,
                57768: 30358,
                57769: 30355,
                57770: 30361,
                57771: 30362,
                57772: 30384,
                57773: 30388,
                57774: 30392,
                57775: 30393,
                57776: 30394,
                57777: 30402,
                57778: 30413,
                57779: 30422,
                57780: 30418,
                57781: 30430,
                57782: 30433,
                57783: 30437,
                57784: 30439,
                57785: 30442,
                57786: 34351,
                57787: 30459,
                57788: 30472,
                57789: 30471,
                57790: 30468,
                57791: 30505,
                57792: 30500,
                57793: 30494,
                57794: 30501,
                57795: 30502,
                57796: 30491,
                57797: 30519,
                57798: 30520,
                57799: 30535,
                57800: 30554,
                57801: 30568,
                57802: 30571,
                57803: 30555,
                57804: 30565,
                57805: 30591,
                57806: 30590,
                57807: 30585,
                57808: 30606,
                57809: 30603,
                57810: 30609,
                57811: 30624,
                57812: 30622,
                57813: 30640,
                57814: 30646,
                57815: 30649,
                57816: 30655,
                57817: 30652,
                57818: 30653,
                57819: 30651,
                57820: 30663,
                57821: 30669,
                57822: 30679,
                57823: 30682,
                57824: 30684,
                57825: 30691,
                57826: 30702,
                57827: 30716,
                57828: 30732,
                57829: 30738,
                57830: 31014,
                57831: 30752,
                57832: 31018,
                57833: 30789,
                57834: 30862,
                57835: 30836,
                57836: 30854,
                57837: 30844,
                57838: 30874,
                57839: 30860,
                57840: 30883,
                57841: 30901,
                57842: 30890,
                57843: 30895,
                57844: 30929,
                57845: 30918,
                57846: 30923,
                57847: 30932,
                57848: 30910,
                57849: 30908,
                57850: 30917,
                57851: 30922,
                57852: 30956,
                57920: 30951,
                57921: 30938,
                57922: 30973,
                57923: 30964,
                57924: 30983,
                57925: 30994,
                57926: 30993,
                57927: 31001,
                57928: 31020,
                57929: 31019,
                57930: 31040,
                57931: 31072,
                57932: 31063,
                57933: 31071,
                57934: 31066,
                57935: 31061,
                57936: 31059,
                57937: 31098,
                57938: 31103,
                57939: 31114,
                57940: 31133,
                57941: 31143,
                57942: 40779,
                57943: 31146,
                57944: 31150,
                57945: 31155,
                57946: 31161,
                57947: 31162,
                57948: 31177,
                57949: 31189,
                57950: 31207,
                57951: 31212,
                57952: 31201,
                57953: 31203,
                57954: 31240,
                57955: 31245,
                57956: 31256,
                57957: 31257,
                57958: 31264,
                57959: 31263,
                57960: 31104,
                57961: 31281,
                57962: 31291,
                57963: 31294,
                57964: 31287,
                57965: 31299,
                57966: 31319,
                57967: 31305,
                57968: 31329,
                57969: 31330,
                57970: 31337,
                57971: 40861,
                57972: 31344,
                57973: 31353,
                57974: 31357,
                57975: 31368,
                57976: 31383,
                57977: 31381,
                57978: 31384,
                57979: 31382,
                57980: 31401,
                57981: 31432,
                57982: 31408,
                57984: 31414,
                57985: 31429,
                57986: 31428,
                57987: 31423,
                57988: 36995,
                57989: 31431,
                57990: 31434,
                57991: 31437,
                57992: 31439,
                57993: 31445,
                57994: 31443,
                57995: 31449,
                57996: 31450,
                57997: 31453,
                57998: 31457,
                57999: 31458,
                58e3: 31462,
                58001: 31469,
                58002: 31472,
                58003: 31490,
                58004: 31503,
                58005: 31498,
                58006: 31494,
                58007: 31539,
                58008: 31512,
                58009: 31513,
                58010: 31518,
                58011: 31541,
                58012: 31528,
                58013: 31542,
                58014: 31568,
                58015: 31610,
                58016: 31492,
                58017: 31565,
                58018: 31499,
                58019: 31564,
                58020: 31557,
                58021: 31605,
                58022: 31589,
                58023: 31604,
                58024: 31591,
                58025: 31600,
                58026: 31601,
                58027: 31596,
                58028: 31598,
                58029: 31645,
                58030: 31640,
                58031: 31647,
                58032: 31629,
                58033: 31644,
                58034: 31642,
                58035: 31627,
                58036: 31634,
                58037: 31631,
                58038: 31581,
                58039: 31641,
                58040: 31691,
                58041: 31681,
                58042: 31692,
                58043: 31695,
                58044: 31668,
                58045: 31686,
                58046: 31709,
                58047: 31721,
                58048: 31761,
                58049: 31764,
                58050: 31718,
                58051: 31717,
                58052: 31840,
                58053: 31744,
                58054: 31751,
                58055: 31763,
                58056: 31731,
                58057: 31735,
                58058: 31767,
                58059: 31757,
                58060: 31734,
                58061: 31779,
                58062: 31783,
                58063: 31786,
                58064: 31775,
                58065: 31799,
                58066: 31787,
                58067: 31805,
                58068: 31820,
                58069: 31811,
                58070: 31828,
                58071: 31823,
                58072: 31808,
                58073: 31824,
                58074: 31832,
                58075: 31839,
                58076: 31844,
                58077: 31830,
                58078: 31845,
                58079: 31852,
                58080: 31861,
                58081: 31875,
                58082: 31888,
                58083: 31908,
                58084: 31917,
                58085: 31906,
                58086: 31915,
                58087: 31905,
                58088: 31912,
                58089: 31923,
                58090: 31922,
                58091: 31921,
                58092: 31918,
                58093: 31929,
                58094: 31933,
                58095: 31936,
                58096: 31941,
                58097: 31938,
                58098: 31960,
                58099: 31954,
                58100: 31964,
                58101: 31970,
                58102: 39739,
                58103: 31983,
                58104: 31986,
                58105: 31988,
                58106: 31990,
                58107: 31994,
                58108: 32006,
                58176: 32002,
                58177: 32028,
                58178: 32021,
                58179: 32010,
                58180: 32069,
                58181: 32075,
                58182: 32046,
                58183: 32050,
                58184: 32063,
                58185: 32053,
                58186: 32070,
                58187: 32115,
                58188: 32086,
                58189: 32078,
                58190: 32114,
                58191: 32104,
                58192: 32110,
                58193: 32079,
                58194: 32099,
                58195: 32147,
                58196: 32137,
                58197: 32091,
                58198: 32143,
                58199: 32125,
                58200: 32155,
                58201: 32186,
                58202: 32174,
                58203: 32163,
                58204: 32181,
                58205: 32199,
                58206: 32189,
                58207: 32171,
                58208: 32317,
                58209: 32162,
                58210: 32175,
                58211: 32220,
                58212: 32184,
                58213: 32159,
                58214: 32176,
                58215: 32216,
                58216: 32221,
                58217: 32228,
                58218: 32222,
                58219: 32251,
                58220: 32242,
                58221: 32225,
                58222: 32261,
                58223: 32266,
                58224: 32291,
                58225: 32289,
                58226: 32274,
                58227: 32305,
                58228: 32287,
                58229: 32265,
                58230: 32267,
                58231: 32290,
                58232: 32326,
                58233: 32358,
                58234: 32315,
                58235: 32309,
                58236: 32313,
                58237: 32323,
                58238: 32311,
                58240: 32306,
                58241: 32314,
                58242: 32359,
                58243: 32349,
                58244: 32342,
                58245: 32350,
                58246: 32345,
                58247: 32346,
                58248: 32377,
                58249: 32362,
                58250: 32361,
                58251: 32380,
                58252: 32379,
                58253: 32387,
                58254: 32213,
                58255: 32381,
                58256: 36782,
                58257: 32383,
                58258: 32392,
                58259: 32393,
                58260: 32396,
                58261: 32402,
                58262: 32400,
                58263: 32403,
                58264: 32404,
                58265: 32406,
                58266: 32398,
                58267: 32411,
                58268: 32412,
                58269: 32568,
                58270: 32570,
                58271: 32581,
                58272: 32588,
                58273: 32589,
                58274: 32590,
                58275: 32592,
                58276: 32593,
                58277: 32597,
                58278: 32596,
                58279: 32600,
                58280: 32607,
                58281: 32608,
                58282: 32616,
                58283: 32617,
                58284: 32615,
                58285: 32632,
                58286: 32642,
                58287: 32646,
                58288: 32643,
                58289: 32648,
                58290: 32647,
                58291: 32652,
                58292: 32660,
                58293: 32670,
                58294: 32669,
                58295: 32666,
                58296: 32675,
                58297: 32687,
                58298: 32690,
                58299: 32697,
                58300: 32686,
                58301: 32694,
                58302: 32696,
                58303: 35697,
                58304: 32709,
                58305: 32710,
                58306: 32714,
                58307: 32725,
                58308: 32724,
                58309: 32737,
                58310: 32742,
                58311: 32745,
                58312: 32755,
                58313: 32761,
                58314: 39132,
                58315: 32774,
                58316: 32772,
                58317: 32779,
                58318: 32786,
                58319: 32792,
                58320: 32793,
                58321: 32796,
                58322: 32801,
                58323: 32808,
                58324: 32831,
                58325: 32827,
                58326: 32842,
                58327: 32838,
                58328: 32850,
                58329: 32856,
                58330: 32858,
                58331: 32863,
                58332: 32866,
                58333: 32872,
                58334: 32883,
                58335: 32882,
                58336: 32880,
                58337: 32886,
                58338: 32889,
                58339: 32893,
                58340: 32895,
                58341: 32900,
                58342: 32902,
                58343: 32901,
                58344: 32923,
                58345: 32915,
                58346: 32922,
                58347: 32941,
                58348: 20880,
                58349: 32940,
                58350: 32987,
                58351: 32997,
                58352: 32985,
                58353: 32989,
                58354: 32964,
                58355: 32986,
                58356: 32982,
                58357: 33033,
                58358: 33007,
                58359: 33009,
                58360: 33051,
                58361: 33065,
                58362: 33059,
                58363: 33071,
                58364: 33099,
                58432: 38539,
                58433: 33094,
                58434: 33086,
                58435: 33107,
                58436: 33105,
                58437: 33020,
                58438: 33137,
                58439: 33134,
                58440: 33125,
                58441: 33126,
                58442: 33140,
                58443: 33155,
                58444: 33160,
                58445: 33162,
                58446: 33152,
                58447: 33154,
                58448: 33184,
                58449: 33173,
                58450: 33188,
                58451: 33187,
                58452: 33119,
                58453: 33171,
                58454: 33193,
                58455: 33200,
                58456: 33205,
                58457: 33214,
                58458: 33208,
                58459: 33213,
                58460: 33216,
                58461: 33218,
                58462: 33210,
                58463: 33225,
                58464: 33229,
                58465: 33233,
                58466: 33241,
                58467: 33240,
                58468: 33224,
                58469: 33242,
                58470: 33247,
                58471: 33248,
                58472: 33255,
                58473: 33274,
                58474: 33275,
                58475: 33278,
                58476: 33281,
                58477: 33282,
                58478: 33285,
                58479: 33287,
                58480: 33290,
                58481: 33293,
                58482: 33296,
                58483: 33302,
                58484: 33321,
                58485: 33323,
                58486: 33336,
                58487: 33331,
                58488: 33344,
                58489: 33369,
                58490: 33368,
                58491: 33373,
                58492: 33370,
                58493: 33375,
                58494: 33380,
                58496: 33378,
                58497: 33384,
                58498: 33386,
                58499: 33387,
                58500: 33326,
                58501: 33393,
                58502: 33399,
                58503: 33400,
                58504: 33406,
                58505: 33421,
                58506: 33426,
                58507: 33451,
                58508: 33439,
                58509: 33467,
                58510: 33452,
                58511: 33505,
                58512: 33507,
                58513: 33503,
                58514: 33490,
                58515: 33524,
                58516: 33523,
                58517: 33530,
                58518: 33683,
                58519: 33539,
                58520: 33531,
                58521: 33529,
                58522: 33502,
                58523: 33542,
                58524: 33500,
                58525: 33545,
                58526: 33497,
                58527: 33589,
                58528: 33588,
                58529: 33558,
                58530: 33586,
                58531: 33585,
                58532: 33600,
                58533: 33593,
                58534: 33616,
                58535: 33605,
                58536: 33583,
                58537: 33579,
                58538: 33559,
                58539: 33560,
                58540: 33669,
                58541: 33690,
                58542: 33706,
                58543: 33695,
                58544: 33698,
                58545: 33686,
                58546: 33571,
                58547: 33678,
                58548: 33671,
                58549: 33674,
                58550: 33660,
                58551: 33717,
                58552: 33651,
                58553: 33653,
                58554: 33696,
                58555: 33673,
                58556: 33704,
                58557: 33780,
                58558: 33811,
                58559: 33771,
                58560: 33742,
                58561: 33789,
                58562: 33795,
                58563: 33752,
                58564: 33803,
                58565: 33729,
                58566: 33783,
                58567: 33799,
                58568: 33760,
                58569: 33778,
                58570: 33805,
                58571: 33826,
                58572: 33824,
                58573: 33725,
                58574: 33848,
                58575: 34054,
                58576: 33787,
                58577: 33901,
                58578: 33834,
                58579: 33852,
                58580: 34138,
                58581: 33924,
                58582: 33911,
                58583: 33899,
                58584: 33965,
                58585: 33902,
                58586: 33922,
                58587: 33897,
                58588: 33862,
                58589: 33836,
                58590: 33903,
                58591: 33913,
                58592: 33845,
                58593: 33994,
                58594: 33890,
                58595: 33977,
                58596: 33983,
                58597: 33951,
                58598: 34009,
                58599: 33997,
                58600: 33979,
                58601: 34010,
                58602: 34e3,
                58603: 33985,
                58604: 33990,
                58605: 34006,
                58606: 33953,
                58607: 34081,
                58608: 34047,
                58609: 34036,
                58610: 34071,
                58611: 34072,
                58612: 34092,
                58613: 34079,
                58614: 34069,
                58615: 34068,
                58616: 34044,
                58617: 34112,
                58618: 34147,
                58619: 34136,
                58620: 34120,
                58688: 34113,
                58689: 34306,
                58690: 34123,
                58691: 34133,
                58692: 34176,
                58693: 34212,
                58694: 34184,
                58695: 34193,
                58696: 34186,
                58697: 34216,
                58698: 34157,
                58699: 34196,
                58700: 34203,
                58701: 34282,
                58702: 34183,
                58703: 34204,
                58704: 34167,
                58705: 34174,
                58706: 34192,
                58707: 34249,
                58708: 34234,
                58709: 34255,
                58710: 34233,
                58711: 34256,
                58712: 34261,
                58713: 34269,
                58714: 34277,
                58715: 34268,
                58716: 34297,
                58717: 34314,
                58718: 34323,
                58719: 34315,
                58720: 34302,
                58721: 34298,
                58722: 34310,
                58723: 34338,
                58724: 34330,
                58725: 34352,
                58726: 34367,
                58727: 34381,
                58728: 20053,
                58729: 34388,
                58730: 34399,
                58731: 34407,
                58732: 34417,
                58733: 34451,
                58734: 34467,
                58735: 34473,
                58736: 34474,
                58737: 34443,
                58738: 34444,
                58739: 34486,
                58740: 34479,
                58741: 34500,
                58742: 34502,
                58743: 34480,
                58744: 34505,
                58745: 34851,
                58746: 34475,
                58747: 34516,
                58748: 34526,
                58749: 34537,
                58750: 34540,
                58752: 34527,
                58753: 34523,
                58754: 34543,
                58755: 34578,
                58756: 34566,
                58757: 34568,
                58758: 34560,
                58759: 34563,
                58760: 34555,
                58761: 34577,
                58762: 34569,
                58763: 34573,
                58764: 34553,
                58765: 34570,
                58766: 34612,
                58767: 34623,
                58768: 34615,
                58769: 34619,
                58770: 34597,
                58771: 34601,
                58772: 34586,
                58773: 34656,
                58774: 34655,
                58775: 34680,
                58776: 34636,
                58777: 34638,
                58778: 34676,
                58779: 34647,
                58780: 34664,
                58781: 34670,
                58782: 34649,
                58783: 34643,
                58784: 34659,
                58785: 34666,
                58786: 34821,
                58787: 34722,
                58788: 34719,
                58789: 34690,
                58790: 34735,
                58791: 34763,
                58792: 34749,
                58793: 34752,
                58794: 34768,
                58795: 38614,
                58796: 34731,
                58797: 34756,
                58798: 34739,
                58799: 34759,
                58800: 34758,
                58801: 34747,
                58802: 34799,
                58803: 34802,
                58804: 34784,
                58805: 34831,
                58806: 34829,
                58807: 34814,
                58808: 34806,
                58809: 34807,
                58810: 34830,
                58811: 34770,
                58812: 34833,
                58813: 34838,
                58814: 34837,
                58815: 34850,
                58816: 34849,
                58817: 34865,
                58818: 34870,
                58819: 34873,
                58820: 34855,
                58821: 34875,
                58822: 34884,
                58823: 34882,
                58824: 34898,
                58825: 34905,
                58826: 34910,
                58827: 34914,
                58828: 34923,
                58829: 34945,
                58830: 34942,
                58831: 34974,
                58832: 34933,
                58833: 34941,
                58834: 34997,
                58835: 34930,
                58836: 34946,
                58837: 34967,
                58838: 34962,
                58839: 34990,
                58840: 34969,
                58841: 34978,
                58842: 34957,
                58843: 34980,
                58844: 34992,
                58845: 35007,
                58846: 34993,
                58847: 35011,
                58848: 35012,
                58849: 35028,
                58850: 35032,
                58851: 35033,
                58852: 35037,
                58853: 35065,
                58854: 35074,
                58855: 35068,
                58856: 35060,
                58857: 35048,
                58858: 35058,
                58859: 35076,
                58860: 35084,
                58861: 35082,
                58862: 35091,
                58863: 35139,
                58864: 35102,
                58865: 35109,
                58866: 35114,
                58867: 35115,
                58868: 35137,
                58869: 35140,
                58870: 35131,
                58871: 35126,
                58872: 35128,
                58873: 35148,
                58874: 35101,
                58875: 35168,
                58876: 35166,
                58944: 35174,
                58945: 35172,
                58946: 35181,
                58947: 35178,
                58948: 35183,
                58949: 35188,
                58950: 35191,
                58951: 35198,
                58952: 35203,
                58953: 35208,
                58954: 35210,
                58955: 35219,
                58956: 35224,
                58957: 35233,
                58958: 35241,
                58959: 35238,
                58960: 35244,
                58961: 35247,
                58962: 35250,
                58963: 35258,
                58964: 35261,
                58965: 35263,
                58966: 35264,
                58967: 35290,
                58968: 35292,
                58969: 35293,
                58970: 35303,
                58971: 35316,
                58972: 35320,
                58973: 35331,
                58974: 35350,
                58975: 35344,
                58976: 35340,
                58977: 35355,
                58978: 35357,
                58979: 35365,
                58980: 35382,
                58981: 35393,
                58982: 35419,
                58983: 35410,
                58984: 35398,
                58985: 35400,
                58986: 35452,
                58987: 35437,
                58988: 35436,
                58989: 35426,
                58990: 35461,
                58991: 35458,
                58992: 35460,
                58993: 35496,
                58994: 35489,
                58995: 35473,
                58996: 35493,
                58997: 35494,
                58998: 35482,
                58999: 35491,
                59e3: 35524,
                59001: 35533,
                59002: 35522,
                59003: 35546,
                59004: 35563,
                59005: 35571,
                59006: 35559,
                59008: 35556,
                59009: 35569,
                59010: 35604,
                59011: 35552,
                59012: 35554,
                59013: 35575,
                59014: 35550,
                59015: 35547,
                59016: 35596,
                59017: 35591,
                59018: 35610,
                59019: 35553,
                59020: 35606,
                59021: 35600,
                59022: 35607,
                59023: 35616,
                59024: 35635,
                59025: 38827,
                59026: 35622,
                59027: 35627,
                59028: 35646,
                59029: 35624,
                59030: 35649,
                59031: 35660,
                59032: 35663,
                59033: 35662,
                59034: 35657,
                59035: 35670,
                59036: 35675,
                59037: 35674,
                59038: 35691,
                59039: 35679,
                59040: 35692,
                59041: 35695,
                59042: 35700,
                59043: 35709,
                59044: 35712,
                59045: 35724,
                59046: 35726,
                59047: 35730,
                59048: 35731,
                59049: 35734,
                59050: 35737,
                59051: 35738,
                59052: 35898,
                59053: 35905,
                59054: 35903,
                59055: 35912,
                59056: 35916,
                59057: 35918,
                59058: 35920,
                59059: 35925,
                59060: 35938,
                59061: 35948,
                59062: 35960,
                59063: 35962,
                59064: 35970,
                59065: 35977,
                59066: 35973,
                59067: 35978,
                59068: 35981,
                59069: 35982,
                59070: 35988,
                59071: 35964,
                59072: 35992,
                59073: 25117,
                59074: 36013,
                59075: 36010,
                59076: 36029,
                59077: 36018,
                59078: 36019,
                59079: 36014,
                59080: 36022,
                59081: 36040,
                59082: 36033,
                59083: 36068,
                59084: 36067,
                59085: 36058,
                59086: 36093,
                59087: 36090,
                59088: 36091,
                59089: 36100,
                59090: 36101,
                59091: 36106,
                59092: 36103,
                59093: 36111,
                59094: 36109,
                59095: 36112,
                59096: 40782,
                59097: 36115,
                59098: 36045,
                59099: 36116,
                59100: 36118,
                59101: 36199,
                59102: 36205,
                59103: 36209,
                59104: 36211,
                59105: 36225,
                59106: 36249,
                59107: 36290,
                59108: 36286,
                59109: 36282,
                59110: 36303,
                59111: 36314,
                59112: 36310,
                59113: 36300,
                59114: 36315,
                59115: 36299,
                59116: 36330,
                59117: 36331,
                59118: 36319,
                59119: 36323,
                59120: 36348,
                59121: 36360,
                59122: 36361,
                59123: 36351,
                59124: 36381,
                59125: 36382,
                59126: 36368,
                59127: 36383,
                59128: 36418,
                59129: 36405,
                59130: 36400,
                59131: 36404,
                59132: 36426,
                59200: 36423,
                59201: 36425,
                59202: 36428,
                59203: 36432,
                59204: 36424,
                59205: 36441,
                59206: 36452,
                59207: 36448,
                59208: 36394,
                59209: 36451,
                59210: 36437,
                59211: 36470,
                59212: 36466,
                59213: 36476,
                59214: 36481,
                59215: 36487,
                59216: 36485,
                59217: 36484,
                59218: 36491,
                59219: 36490,
                59220: 36499,
                59221: 36497,
                59222: 36500,
                59223: 36505,
                59224: 36522,
                59225: 36513,
                59226: 36524,
                59227: 36528,
                59228: 36550,
                59229: 36529,
                59230: 36542,
                59231: 36549,
                59232: 36552,
                59233: 36555,
                59234: 36571,
                59235: 36579,
                59236: 36604,
                59237: 36603,
                59238: 36587,
                59239: 36606,
                59240: 36618,
                59241: 36613,
                59242: 36629,
                59243: 36626,
                59244: 36633,
                59245: 36627,
                59246: 36636,
                59247: 36639,
                59248: 36635,
                59249: 36620,
                59250: 36646,
                59251: 36659,
                59252: 36667,
                59253: 36665,
                59254: 36677,
                59255: 36674,
                59256: 36670,
                59257: 36684,
                59258: 36681,
                59259: 36678,
                59260: 36686,
                59261: 36695,
                59262: 36700,
                59264: 36706,
                59265: 36707,
                59266: 36708,
                59267: 36764,
                59268: 36767,
                59269: 36771,
                59270: 36781,
                59271: 36783,
                59272: 36791,
                59273: 36826,
                59274: 36837,
                59275: 36834,
                59276: 36842,
                59277: 36847,
                59278: 36999,
                59279: 36852,
                59280: 36869,
                59281: 36857,
                59282: 36858,
                59283: 36881,
                59284: 36885,
                59285: 36897,
                59286: 36877,
                59287: 36894,
                59288: 36886,
                59289: 36875,
                59290: 36903,
                59291: 36918,
                59292: 36917,
                59293: 36921,
                59294: 36856,
                59295: 36943,
                59296: 36944,
                59297: 36945,
                59298: 36946,
                59299: 36878,
                59300: 36937,
                59301: 36926,
                59302: 36950,
                59303: 36952,
                59304: 36958,
                59305: 36968,
                59306: 36975,
                59307: 36982,
                59308: 38568,
                59309: 36978,
                59310: 36994,
                59311: 36989,
                59312: 36993,
                59313: 36992,
                59314: 37002,
                59315: 37001,
                59316: 37007,
                59317: 37032,
                59318: 37039,
                59319: 37041,
                59320: 37045,
                59321: 37090,
                59322: 37092,
                59323: 25160,
                59324: 37083,
                59325: 37122,
                59326: 37138,
                59327: 37145,
                59328: 37170,
                59329: 37168,
                59330: 37194,
                59331: 37206,
                59332: 37208,
                59333: 37219,
                59334: 37221,
                59335: 37225,
                59336: 37235,
                59337: 37234,
                59338: 37259,
                59339: 37257,
                59340: 37250,
                59341: 37282,
                59342: 37291,
                59343: 37295,
                59344: 37290,
                59345: 37301,
                59346: 37300,
                59347: 37306,
                59348: 37312,
                59349: 37313,
                59350: 37321,
                59351: 37323,
                59352: 37328,
                59353: 37334,
                59354: 37343,
                59355: 37345,
                59356: 37339,
                59357: 37372,
                59358: 37365,
                59359: 37366,
                59360: 37406,
                59361: 37375,
                59362: 37396,
                59363: 37420,
                59364: 37397,
                59365: 37393,
                59366: 37470,
                59367: 37463,
                59368: 37445,
                59369: 37449,
                59370: 37476,
                59371: 37448,
                59372: 37525,
                59373: 37439,
                59374: 37451,
                59375: 37456,
                59376: 37532,
                59377: 37526,
                59378: 37523,
                59379: 37531,
                59380: 37466,
                59381: 37583,
                59382: 37561,
                59383: 37559,
                59384: 37609,
                59385: 37647,
                59386: 37626,
                59387: 37700,
                59388: 37678,
                59456: 37657,
                59457: 37666,
                59458: 37658,
                59459: 37667,
                59460: 37690,
                59461: 37685,
                59462: 37691,
                59463: 37724,
                59464: 37728,
                59465: 37756,
                59466: 37742,
                59467: 37718,
                59468: 37808,
                59469: 37804,
                59470: 37805,
                59471: 37780,
                59472: 37817,
                59473: 37846,
                59474: 37847,
                59475: 37864,
                59476: 37861,
                59477: 37848,
                59478: 37827,
                59479: 37853,
                59480: 37840,
                59481: 37832,
                59482: 37860,
                59483: 37914,
                59484: 37908,
                59485: 37907,
                59486: 37891,
                59487: 37895,
                59488: 37904,
                59489: 37942,
                59490: 37931,
                59491: 37941,
                59492: 37921,
                59493: 37946,
                59494: 37953,
                59495: 37970,
                59496: 37956,
                59497: 37979,
                59498: 37984,
                59499: 37986,
                59500: 37982,
                59501: 37994,
                59502: 37417,
                59503: 38e3,
                59504: 38005,
                59505: 38007,
                59506: 38013,
                59507: 37978,
                59508: 38012,
                59509: 38014,
                59510: 38017,
                59511: 38015,
                59512: 38274,
                59513: 38279,
                59514: 38282,
                59515: 38292,
                59516: 38294,
                59517: 38296,
                59518: 38297,
                59520: 38304,
                59521: 38312,
                59522: 38311,
                59523: 38317,
                59524: 38332,
                59525: 38331,
                59526: 38329,
                59527: 38334,
                59528: 38346,
                59529: 28662,
                59530: 38339,
                59531: 38349,
                59532: 38348,
                59533: 38357,
                59534: 38356,
                59535: 38358,
                59536: 38364,
                59537: 38369,
                59538: 38373,
                59539: 38370,
                59540: 38433,
                59541: 38440,
                59542: 38446,
                59543: 38447,
                59544: 38466,
                59545: 38476,
                59546: 38479,
                59547: 38475,
                59548: 38519,
                59549: 38492,
                59550: 38494,
                59551: 38493,
                59552: 38495,
                59553: 38502,
                59554: 38514,
                59555: 38508,
                59556: 38541,
                59557: 38552,
                59558: 38549,
                59559: 38551,
                59560: 38570,
                59561: 38567,
                59562: 38577,
                59563: 38578,
                59564: 38576,
                59565: 38580,
                59566: 38582,
                59567: 38584,
                59568: 38585,
                59569: 38606,
                59570: 38603,
                59571: 38601,
                59572: 38605,
                59573: 35149,
                59574: 38620,
                59575: 38669,
                59576: 38613,
                59577: 38649,
                59578: 38660,
                59579: 38662,
                59580: 38664,
                59581: 38675,
                59582: 38670,
                59583: 38673,
                59584: 38671,
                59585: 38678,
                59586: 38681,
                59587: 38692,
                59588: 38698,
                59589: 38704,
                59590: 38713,
                59591: 38717,
                59592: 38718,
                59593: 38724,
                59594: 38726,
                59595: 38728,
                59596: 38722,
                59597: 38729,
                59598: 38748,
                59599: 38752,
                59600: 38756,
                59601: 38758,
                59602: 38760,
                59603: 21202,
                59604: 38763,
                59605: 38769,
                59606: 38777,
                59607: 38789,
                59608: 38780,
                59609: 38785,
                59610: 38778,
                59611: 38790,
                59612: 38795,
                59613: 38799,
                59614: 38800,
                59615: 38812,
                59616: 38824,
                59617: 38822,
                59618: 38819,
                59619: 38835,
                59620: 38836,
                59621: 38851,
                59622: 38854,
                59623: 38856,
                59624: 38859,
                59625: 38876,
                59626: 38893,
                59627: 40783,
                59628: 38898,
                59629: 31455,
                59630: 38902,
                59631: 38901,
                59632: 38927,
                59633: 38924,
                59634: 38968,
                59635: 38948,
                59636: 38945,
                59637: 38967,
                59638: 38973,
                59639: 38982,
                59640: 38991,
                59641: 38987,
                59642: 39019,
                59643: 39023,
                59644: 39024,
                59712: 39025,
                59713: 39028,
                59714: 39027,
                59715: 39082,
                59716: 39087,
                59717: 39089,
                59718: 39094,
                59719: 39108,
                59720: 39107,
                59721: 39110,
                59722: 39145,
                59723: 39147,
                59724: 39171,
                59725: 39177,
                59726: 39186,
                59727: 39188,
                59728: 39192,
                59729: 39201,
                59730: 39197,
                59731: 39198,
                59732: 39204,
                59733: 39200,
                59734: 39212,
                59735: 39214,
                59736: 39229,
                59737: 39230,
                59738: 39234,
                59739: 39241,
                59740: 39237,
                59741: 39248,
                59742: 39243,
                59743: 39249,
                59744: 39250,
                59745: 39244,
                59746: 39253,
                59747: 39319,
                59748: 39320,
                59749: 39333,
                59750: 39341,
                59751: 39342,
                59752: 39356,
                59753: 39391,
                59754: 39387,
                59755: 39389,
                59756: 39384,
                59757: 39377,
                59758: 39405,
                59759: 39406,
                59760: 39409,
                59761: 39410,
                59762: 39419,
                59763: 39416,
                59764: 39425,
                59765: 39439,
                59766: 39429,
                59767: 39394,
                59768: 39449,
                59769: 39467,
                59770: 39479,
                59771: 39493,
                59772: 39490,
                59773: 39488,
                59774: 39491,
                59776: 39486,
                59777: 39509,
                59778: 39501,
                59779: 39515,
                59780: 39511,
                59781: 39519,
                59782: 39522,
                59783: 39525,
                59784: 39524,
                59785: 39529,
                59786: 39531,
                59787: 39530,
                59788: 39597,
                59789: 39600,
                59790: 39612,
                59791: 39616,
                59792: 39631,
                59793: 39633,
                59794: 39635,
                59795: 39636,
                59796: 39646,
                59797: 39647,
                59798: 39650,
                59799: 39651,
                59800: 39654,
                59801: 39663,
                59802: 39659,
                59803: 39662,
                59804: 39668,
                59805: 39665,
                59806: 39671,
                59807: 39675,
                59808: 39686,
                59809: 39704,
                59810: 39706,
                59811: 39711,
                59812: 39714,
                59813: 39715,
                59814: 39717,
                59815: 39719,
                59816: 39720,
                59817: 39721,
                59818: 39722,
                59819: 39726,
                59820: 39727,
                59821: 39730,
                59822: 39748,
                59823: 39747,
                59824: 39759,
                59825: 39757,
                59826: 39758,
                59827: 39761,
                59828: 39768,
                59829: 39796,
                59830: 39827,
                59831: 39811,
                59832: 39825,
                59833: 39830,
                59834: 39831,
                59835: 39839,
                59836: 39840,
                59837: 39848,
                59838: 39860,
                59839: 39872,
                59840: 39882,
                59841: 39865,
                59842: 39878,
                59843: 39887,
                59844: 39889,
                59845: 39890,
                59846: 39907,
                59847: 39906,
                59848: 39908,
                59849: 39892,
                59850: 39905,
                59851: 39994,
                59852: 39922,
                59853: 39921,
                59854: 39920,
                59855: 39957,
                59856: 39956,
                59857: 39945,
                59858: 39955,
                59859: 39948,
                59860: 39942,
                59861: 39944,
                59862: 39954,
                59863: 39946,
                59864: 39940,
                59865: 39982,
                59866: 39963,
                59867: 39973,
                59868: 39972,
                59869: 39969,
                59870: 39984,
                59871: 40007,
                59872: 39986,
                59873: 40006,
                59874: 39998,
                59875: 40026,
                59876: 40032,
                59877: 40039,
                59878: 40054,
                59879: 40056,
                59880: 40167,
                59881: 40172,
                59882: 40176,
                59883: 40201,
                59884: 40200,
                59885: 40171,
                59886: 40195,
                59887: 40198,
                59888: 40234,
                59889: 40230,
                59890: 40367,
                59891: 40227,
                59892: 40223,
                59893: 40260,
                59894: 40213,
                59895: 40210,
                59896: 40257,
                59897: 40255,
                59898: 40254,
                59899: 40262,
                59900: 40264,
                59968: 40285,
                59969: 40286,
                59970: 40292,
                59971: 40273,
                59972: 40272,
                59973: 40281,
                59974: 40306,
                59975: 40329,
                59976: 40327,
                59977: 40363,
                59978: 40303,
                59979: 40314,
                59980: 40346,
                59981: 40356,
                59982: 40361,
                59983: 40370,
                59984: 40388,
                59985: 40385,
                59986: 40379,
                59987: 40376,
                59988: 40378,
                59989: 40390,
                59990: 40399,
                59991: 40386,
                59992: 40409,
                59993: 40403,
                59994: 40440,
                59995: 40422,
                59996: 40429,
                59997: 40431,
                59998: 40445,
                59999: 40474,
                6e4: 40475,
                60001: 40478,
                60002: 40565,
                60003: 40569,
                60004: 40573,
                60005: 40577,
                60006: 40584,
                60007: 40587,
                60008: 40588,
                60009: 40594,
                60010: 40597,
                60011: 40593,
                60012: 40605,
                60013: 40613,
                60014: 40617,
                60015: 40632,
                60016: 40618,
                60017: 40621,
                60018: 38753,
                60019: 40652,
                60020: 40654,
                60021: 40655,
                60022: 40656,
                60023: 40660,
                60024: 40668,
                60025: 40670,
                60026: 40669,
                60027: 40672,
                60028: 40677,
                60029: 40680,
                60030: 40687,
                60032: 40692,
                60033: 40694,
                60034: 40695,
                60035: 40697,
                60036: 40699,
                60037: 40700,
                60038: 40701,
                60039: 40711,
                60040: 40712,
                60041: 30391,
                60042: 40725,
                60043: 40737,
                60044: 40748,
                60045: 40766,
                60046: 40778,
                60047: 40786,
                60048: 40788,
                60049: 40803,
                60050: 40799,
                60051: 40800,
                60052: 40801,
                60053: 40806,
                60054: 40807,
                60055: 40812,
                60056: 40810,
                60057: 40823,
                60058: 40818,
                60059: 40822,
                60060: 40853,
                60061: 40860,
                60062: 40864,
                60063: 22575,
                60064: 27079,
                60065: 36953,
                60066: 29796,
                60067: 20956,
                60068: 29081
              };
            }),
            /* 9 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var GenericGF_1 = __webpack_require__(1);
              var GenericGFPoly_1 = __webpack_require__(2);
              function runEuclideanAlgorithm(field, a, b, R) {
                var _a;
                if (a.degree() < b.degree()) {
                  _a = [b, a], a = _a[0], b = _a[1];
                }
                var rLast = a;
                var r = b;
                var tLast = field.zero;
                var t = field.one;
                while (r.degree() >= R / 2) {
                  var rLastLast = rLast;
                  var tLastLast = tLast;
                  rLast = r;
                  tLast = t;
                  if (rLast.isZero()) {
                    return null;
                  }
                  r = rLastLast;
                  var q = field.zero;
                  var denominatorLeadingTerm = rLast.getCoefficient(rLast.degree());
                  var dltInverse = field.inverse(denominatorLeadingTerm);
                  while (r.degree() >= rLast.degree() && !r.isZero()) {
                    var degreeDiff = r.degree() - rLast.degree();
                    var scale = field.multiply(r.getCoefficient(r.degree()), dltInverse);
                    q = q.addOrSubtract(field.buildMonomial(degreeDiff, scale));
                    r = r.addOrSubtract(rLast.multiplyByMonomial(degreeDiff, scale));
                  }
                  t = q.multiplyPoly(tLast).addOrSubtract(tLastLast);
                  if (r.degree() >= rLast.degree()) {
                    return null;
                  }
                }
                var sigmaTildeAtZero = t.getCoefficient(0);
                if (sigmaTildeAtZero === 0) {
                  return null;
                }
                var inverse = field.inverse(sigmaTildeAtZero);
                return [t.multiply(inverse), r.multiply(inverse)];
              }
              function findErrorLocations(field, errorLocator) {
                var numErrors = errorLocator.degree();
                if (numErrors === 1) {
                  return [errorLocator.getCoefficient(1)];
                }
                var result = new Array(numErrors);
                var errorCount = 0;
                for (var i = 1; i < field.size && errorCount < numErrors; i++) {
                  if (errorLocator.evaluateAt(i) === 0) {
                    result[errorCount] = field.inverse(i);
                    errorCount++;
                  }
                }
                if (errorCount !== numErrors) {
                  return null;
                }
                return result;
              }
              function findErrorMagnitudes(field, errorEvaluator, errorLocations) {
                var s = errorLocations.length;
                var result = new Array(s);
                for (var i = 0; i < s; i++) {
                  var xiInverse = field.inverse(errorLocations[i]);
                  var denominator = 1;
                  for (var j = 0; j < s; j++) {
                    if (i !== j) {
                      denominator = field.multiply(denominator, GenericGF_1.addOrSubtractGF(1, field.multiply(errorLocations[j], xiInverse)));
                    }
                  }
                  result[i] = field.multiply(errorEvaluator.evaluateAt(xiInverse), field.inverse(denominator));
                  if (field.generatorBase !== 0) {
                    result[i] = field.multiply(result[i], xiInverse);
                  }
                }
                return result;
              }
              function decode(bytes, twoS) {
                var outputBytes = new Uint8ClampedArray(bytes.length);
                outputBytes.set(bytes);
                var field = new GenericGF_1.default(285, 256, 0);
                var poly = new GenericGFPoly_1.default(field, outputBytes);
                var syndromeCoefficients = new Uint8ClampedArray(twoS);
                var error = false;
                for (var s = 0; s < twoS; s++) {
                  var evaluation = poly.evaluateAt(field.exp(s + field.generatorBase));
                  syndromeCoefficients[syndromeCoefficients.length - 1 - s] = evaluation;
                  if (evaluation !== 0) {
                    error = true;
                  }
                }
                if (!error) {
                  return outputBytes;
                }
                var syndrome = new GenericGFPoly_1.default(field, syndromeCoefficients);
                var sigmaOmega = runEuclideanAlgorithm(field, field.buildMonomial(twoS, 1), syndrome, twoS);
                if (sigmaOmega === null) {
                  return null;
                }
                var errorLocations = findErrorLocations(field, sigmaOmega[0]);
                if (errorLocations == null) {
                  return null;
                }
                var errorMagnitudes = findErrorMagnitudes(field, sigmaOmega[1], errorLocations);
                for (var i = 0; i < errorLocations.length; i++) {
                  var position = outputBytes.length - 1 - field.log(errorLocations[i]);
                  if (position < 0) {
                    return null;
                  }
                  outputBytes[position] = GenericGF_1.addOrSubtractGF(outputBytes[position], errorMagnitudes[i]);
                }
                return outputBytes;
              }
              exports2.decode = decode;
            }),
            /* 10 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              exports2.VERSIONS = [
                {
                  infoBits: null,
                  versionNumber: 1,
                  alignmentPatternCenters: [],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 7,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 19 }]
                    },
                    {
                      ecCodewordsPerBlock: 10,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 16 }]
                    },
                    {
                      ecCodewordsPerBlock: 13,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 13 }]
                    },
                    {
                      ecCodewordsPerBlock: 17,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 9 }]
                    }
                  ]
                },
                {
                  infoBits: null,
                  versionNumber: 2,
                  alignmentPatternCenters: [6, 18],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 10,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 34 }]
                    },
                    {
                      ecCodewordsPerBlock: 16,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 28 }]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 22 }]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 16 }]
                    }
                  ]
                },
                {
                  infoBits: null,
                  versionNumber: 3,
                  alignmentPatternCenters: [6, 22],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 15,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 55 }]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 44 }]
                    },
                    {
                      ecCodewordsPerBlock: 18,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 17 }]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 13 }]
                    }
                  ]
                },
                {
                  infoBits: null,
                  versionNumber: 4,
                  alignmentPatternCenters: [6, 26],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 20,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 80 }]
                    },
                    {
                      ecCodewordsPerBlock: 18,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 32 }]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 24 }]
                    },
                    {
                      ecCodewordsPerBlock: 16,
                      ecBlocks: [{ numBlocks: 4, dataCodewordsPerBlock: 9 }]
                    }
                  ]
                },
                {
                  infoBits: null,
                  versionNumber: 5,
                  alignmentPatternCenters: [6, 30],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [{ numBlocks: 1, dataCodewordsPerBlock: 108 }]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 43 }]
                    },
                    {
                      ecCodewordsPerBlock: 18,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 15 },
                        { numBlocks: 2, dataCodewordsPerBlock: 16 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 11 },
                        { numBlocks: 2, dataCodewordsPerBlock: 12 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: null,
                  versionNumber: 6,
                  alignmentPatternCenters: [6, 34],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 18,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 68 }]
                    },
                    {
                      ecCodewordsPerBlock: 16,
                      ecBlocks: [{ numBlocks: 4, dataCodewordsPerBlock: 27 }]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [{ numBlocks: 4, dataCodewordsPerBlock: 19 }]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [{ numBlocks: 4, dataCodewordsPerBlock: 15 }]
                    }
                  ]
                },
                {
                  infoBits: 31892,
                  versionNumber: 7,
                  alignmentPatternCenters: [6, 22, 38],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 20,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 78 }]
                    },
                    {
                      ecCodewordsPerBlock: 18,
                      ecBlocks: [{ numBlocks: 4, dataCodewordsPerBlock: 31 }]
                    },
                    {
                      ecCodewordsPerBlock: 18,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 14 },
                        { numBlocks: 4, dataCodewordsPerBlock: 15 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 13 },
                        { numBlocks: 1, dataCodewordsPerBlock: 14 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 34236,
                  versionNumber: 8,
                  alignmentPatternCenters: [6, 24, 42],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 97 }]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 38 },
                        { numBlocks: 2, dataCodewordsPerBlock: 39 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 18 },
                        { numBlocks: 2, dataCodewordsPerBlock: 19 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 14 },
                        { numBlocks: 2, dataCodewordsPerBlock: 15 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 39577,
                  versionNumber: 9,
                  alignmentPatternCenters: [6, 26, 46],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [{ numBlocks: 2, dataCodewordsPerBlock: 116 }]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 36 },
                        { numBlocks: 2, dataCodewordsPerBlock: 37 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 20,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 16 },
                        { numBlocks: 4, dataCodewordsPerBlock: 17 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 12 },
                        { numBlocks: 4, dataCodewordsPerBlock: 13 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 42195,
                  versionNumber: 10,
                  alignmentPatternCenters: [6, 28, 50],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 18,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 68 },
                        { numBlocks: 2, dataCodewordsPerBlock: 69 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 43 },
                        { numBlocks: 1, dataCodewordsPerBlock: 44 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 6, dataCodewordsPerBlock: 19 },
                        { numBlocks: 2, dataCodewordsPerBlock: 20 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 6, dataCodewordsPerBlock: 15 },
                        { numBlocks: 2, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 48118,
                  versionNumber: 11,
                  alignmentPatternCenters: [6, 30, 54],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 20,
                      ecBlocks: [{ numBlocks: 4, dataCodewordsPerBlock: 81 }]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 1, dataCodewordsPerBlock: 50 },
                        { numBlocks: 4, dataCodewordsPerBlock: 51 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 22 },
                        { numBlocks: 4, dataCodewordsPerBlock: 23 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 12 },
                        { numBlocks: 8, dataCodewordsPerBlock: 13 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 51042,
                  versionNumber: 12,
                  alignmentPatternCenters: [6, 32, 58],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 92 },
                        { numBlocks: 2, dataCodewordsPerBlock: 93 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 6, dataCodewordsPerBlock: 36 },
                        { numBlocks: 2, dataCodewordsPerBlock: 37 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 20 },
                        { numBlocks: 6, dataCodewordsPerBlock: 21 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 7, dataCodewordsPerBlock: 14 },
                        { numBlocks: 4, dataCodewordsPerBlock: 15 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 55367,
                  versionNumber: 13,
                  alignmentPatternCenters: [6, 34, 62],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [{ numBlocks: 4, dataCodewordsPerBlock: 107 }]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 8, dataCodewordsPerBlock: 37 },
                        { numBlocks: 1, dataCodewordsPerBlock: 38 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 8, dataCodewordsPerBlock: 20 },
                        { numBlocks: 4, dataCodewordsPerBlock: 21 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 12, dataCodewordsPerBlock: 11 },
                        { numBlocks: 4, dataCodewordsPerBlock: 12 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 58893,
                  versionNumber: 14,
                  alignmentPatternCenters: [6, 26, 46, 66],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 115 },
                        { numBlocks: 1, dataCodewordsPerBlock: 116 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 40 },
                        { numBlocks: 5, dataCodewordsPerBlock: 41 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 20,
                      ecBlocks: [
                        { numBlocks: 11, dataCodewordsPerBlock: 16 },
                        { numBlocks: 5, dataCodewordsPerBlock: 17 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 11, dataCodewordsPerBlock: 12 },
                        { numBlocks: 5, dataCodewordsPerBlock: 13 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 63784,
                  versionNumber: 15,
                  alignmentPatternCenters: [6, 26, 48, 70],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 22,
                      ecBlocks: [
                        { numBlocks: 5, dataCodewordsPerBlock: 87 },
                        { numBlocks: 1, dataCodewordsPerBlock: 88 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 5, dataCodewordsPerBlock: 41 },
                        { numBlocks: 5, dataCodewordsPerBlock: 42 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 5, dataCodewordsPerBlock: 24 },
                        { numBlocks: 7, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 11, dataCodewordsPerBlock: 12 },
                        { numBlocks: 7, dataCodewordsPerBlock: 13 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 68472,
                  versionNumber: 16,
                  alignmentPatternCenters: [6, 26, 50, 74],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 5, dataCodewordsPerBlock: 98 },
                        { numBlocks: 1, dataCodewordsPerBlock: 99 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 7, dataCodewordsPerBlock: 45 },
                        { numBlocks: 3, dataCodewordsPerBlock: 46 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [
                        { numBlocks: 15, dataCodewordsPerBlock: 19 },
                        { numBlocks: 2, dataCodewordsPerBlock: 20 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 15 },
                        { numBlocks: 13, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 70749,
                  versionNumber: 17,
                  alignmentPatternCenters: [6, 30, 54, 78],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 1, dataCodewordsPerBlock: 107 },
                        { numBlocks: 5, dataCodewordsPerBlock: 108 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 10, dataCodewordsPerBlock: 46 },
                        { numBlocks: 1, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 1, dataCodewordsPerBlock: 22 },
                        { numBlocks: 15, dataCodewordsPerBlock: 23 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 14 },
                        { numBlocks: 17, dataCodewordsPerBlock: 15 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 76311,
                  versionNumber: 18,
                  alignmentPatternCenters: [6, 30, 56, 82],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 5, dataCodewordsPerBlock: 120 },
                        { numBlocks: 1, dataCodewordsPerBlock: 121 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 9, dataCodewordsPerBlock: 43 },
                        { numBlocks: 4, dataCodewordsPerBlock: 44 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 17, dataCodewordsPerBlock: 22 },
                        { numBlocks: 1, dataCodewordsPerBlock: 23 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 14 },
                        { numBlocks: 19, dataCodewordsPerBlock: 15 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 79154,
                  versionNumber: 19,
                  alignmentPatternCenters: [6, 30, 58, 86],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 113 },
                        { numBlocks: 4, dataCodewordsPerBlock: 114 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 44 },
                        { numBlocks: 11, dataCodewordsPerBlock: 45 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 17, dataCodewordsPerBlock: 21 },
                        { numBlocks: 4, dataCodewordsPerBlock: 22 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 9, dataCodewordsPerBlock: 13 },
                        { numBlocks: 16, dataCodewordsPerBlock: 14 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 84390,
                  versionNumber: 20,
                  alignmentPatternCenters: [6, 34, 62, 90],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 107 },
                        { numBlocks: 5, dataCodewordsPerBlock: 108 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 41 },
                        { numBlocks: 13, dataCodewordsPerBlock: 42 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 15, dataCodewordsPerBlock: 24 },
                        { numBlocks: 5, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 15, dataCodewordsPerBlock: 15 },
                        { numBlocks: 10, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 87683,
                  versionNumber: 21,
                  alignmentPatternCenters: [6, 28, 50, 72, 94],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 116 },
                        { numBlocks: 4, dataCodewordsPerBlock: 117 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [{ numBlocks: 17, dataCodewordsPerBlock: 42 }]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 17, dataCodewordsPerBlock: 22 },
                        { numBlocks: 6, dataCodewordsPerBlock: 23 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 19, dataCodewordsPerBlock: 16 },
                        { numBlocks: 6, dataCodewordsPerBlock: 17 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 92361,
                  versionNumber: 22,
                  alignmentPatternCenters: [6, 26, 50, 74, 98],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 111 },
                        { numBlocks: 7, dataCodewordsPerBlock: 112 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [{ numBlocks: 17, dataCodewordsPerBlock: 46 }]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 7, dataCodewordsPerBlock: 24 },
                        { numBlocks: 16, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 24,
                      ecBlocks: [{ numBlocks: 34, dataCodewordsPerBlock: 13 }]
                    }
                  ]
                },
                {
                  infoBits: 96236,
                  versionNumber: 23,
                  alignmentPatternCenters: [6, 30, 54, 74, 102],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 121 },
                        { numBlocks: 5, dataCodewordsPerBlock: 122 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 47 },
                        { numBlocks: 14, dataCodewordsPerBlock: 48 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 11, dataCodewordsPerBlock: 24 },
                        { numBlocks: 14, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 16, dataCodewordsPerBlock: 15 },
                        { numBlocks: 14, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 102084,
                  versionNumber: 24,
                  alignmentPatternCenters: [6, 28, 54, 80, 106],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 6, dataCodewordsPerBlock: 117 },
                        { numBlocks: 4, dataCodewordsPerBlock: 118 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 6, dataCodewordsPerBlock: 45 },
                        { numBlocks: 14, dataCodewordsPerBlock: 46 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 11, dataCodewordsPerBlock: 24 },
                        { numBlocks: 16, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 30, dataCodewordsPerBlock: 16 },
                        { numBlocks: 2, dataCodewordsPerBlock: 17 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 102881,
                  versionNumber: 25,
                  alignmentPatternCenters: [6, 32, 58, 84, 110],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 26,
                      ecBlocks: [
                        { numBlocks: 8, dataCodewordsPerBlock: 106 },
                        { numBlocks: 4, dataCodewordsPerBlock: 107 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 8, dataCodewordsPerBlock: 47 },
                        { numBlocks: 13, dataCodewordsPerBlock: 48 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 7, dataCodewordsPerBlock: 24 },
                        { numBlocks: 22, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 22, dataCodewordsPerBlock: 15 },
                        { numBlocks: 13, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 110507,
                  versionNumber: 26,
                  alignmentPatternCenters: [6, 30, 58, 86, 114],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 10, dataCodewordsPerBlock: 114 },
                        { numBlocks: 2, dataCodewordsPerBlock: 115 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 19, dataCodewordsPerBlock: 46 },
                        { numBlocks: 4, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 28, dataCodewordsPerBlock: 22 },
                        { numBlocks: 6, dataCodewordsPerBlock: 23 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 33, dataCodewordsPerBlock: 16 },
                        { numBlocks: 4, dataCodewordsPerBlock: 17 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 110734,
                  versionNumber: 27,
                  alignmentPatternCenters: [6, 34, 62, 90, 118],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 8, dataCodewordsPerBlock: 122 },
                        { numBlocks: 4, dataCodewordsPerBlock: 123 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 22, dataCodewordsPerBlock: 45 },
                        { numBlocks: 3, dataCodewordsPerBlock: 46 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 8, dataCodewordsPerBlock: 23 },
                        { numBlocks: 26, dataCodewordsPerBlock: 24 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 12, dataCodewordsPerBlock: 15 },
                        { numBlocks: 28, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 117786,
                  versionNumber: 28,
                  alignmentPatternCenters: [6, 26, 50, 74, 98, 122],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 117 },
                        { numBlocks: 10, dataCodewordsPerBlock: 118 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 3, dataCodewordsPerBlock: 45 },
                        { numBlocks: 23, dataCodewordsPerBlock: 46 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 24 },
                        { numBlocks: 31, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 11, dataCodewordsPerBlock: 15 },
                        { numBlocks: 31, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 119615,
                  versionNumber: 29,
                  alignmentPatternCenters: [6, 30, 54, 78, 102, 126],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 7, dataCodewordsPerBlock: 116 },
                        { numBlocks: 7, dataCodewordsPerBlock: 117 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 21, dataCodewordsPerBlock: 45 },
                        { numBlocks: 7, dataCodewordsPerBlock: 46 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 1, dataCodewordsPerBlock: 23 },
                        { numBlocks: 37, dataCodewordsPerBlock: 24 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 19, dataCodewordsPerBlock: 15 },
                        { numBlocks: 26, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 126325,
                  versionNumber: 30,
                  alignmentPatternCenters: [6, 26, 52, 78, 104, 130],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 5, dataCodewordsPerBlock: 115 },
                        { numBlocks: 10, dataCodewordsPerBlock: 116 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 19, dataCodewordsPerBlock: 47 },
                        { numBlocks: 10, dataCodewordsPerBlock: 48 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 15, dataCodewordsPerBlock: 24 },
                        { numBlocks: 25, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 23, dataCodewordsPerBlock: 15 },
                        { numBlocks: 25, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 127568,
                  versionNumber: 31,
                  alignmentPatternCenters: [6, 30, 56, 82, 108, 134],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 13, dataCodewordsPerBlock: 115 },
                        { numBlocks: 3, dataCodewordsPerBlock: 116 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 46 },
                        { numBlocks: 29, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 42, dataCodewordsPerBlock: 24 },
                        { numBlocks: 1, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 23, dataCodewordsPerBlock: 15 },
                        { numBlocks: 28, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 133589,
                  versionNumber: 32,
                  alignmentPatternCenters: [6, 34, 60, 86, 112, 138],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [{ numBlocks: 17, dataCodewordsPerBlock: 115 }]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 10, dataCodewordsPerBlock: 46 },
                        { numBlocks: 23, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 10, dataCodewordsPerBlock: 24 },
                        { numBlocks: 35, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 19, dataCodewordsPerBlock: 15 },
                        { numBlocks: 35, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 136944,
                  versionNumber: 33,
                  alignmentPatternCenters: [6, 30, 58, 86, 114, 142],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 17, dataCodewordsPerBlock: 115 },
                        { numBlocks: 1, dataCodewordsPerBlock: 116 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 14, dataCodewordsPerBlock: 46 },
                        { numBlocks: 21, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 29, dataCodewordsPerBlock: 24 },
                        { numBlocks: 19, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 11, dataCodewordsPerBlock: 15 },
                        { numBlocks: 46, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 141498,
                  versionNumber: 34,
                  alignmentPatternCenters: [6, 34, 62, 90, 118, 146],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 13, dataCodewordsPerBlock: 115 },
                        { numBlocks: 6, dataCodewordsPerBlock: 116 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 14, dataCodewordsPerBlock: 46 },
                        { numBlocks: 23, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 44, dataCodewordsPerBlock: 24 },
                        { numBlocks: 7, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 59, dataCodewordsPerBlock: 16 },
                        { numBlocks: 1, dataCodewordsPerBlock: 17 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 145311,
                  versionNumber: 35,
                  alignmentPatternCenters: [6, 30, 54, 78, 102, 126, 150],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 12, dataCodewordsPerBlock: 121 },
                        { numBlocks: 7, dataCodewordsPerBlock: 122 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 12, dataCodewordsPerBlock: 47 },
                        { numBlocks: 26, dataCodewordsPerBlock: 48 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 39, dataCodewordsPerBlock: 24 },
                        { numBlocks: 14, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 22, dataCodewordsPerBlock: 15 },
                        { numBlocks: 41, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 150283,
                  versionNumber: 36,
                  alignmentPatternCenters: [6, 24, 50, 76, 102, 128, 154],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 6, dataCodewordsPerBlock: 121 },
                        { numBlocks: 14, dataCodewordsPerBlock: 122 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 6, dataCodewordsPerBlock: 47 },
                        { numBlocks: 34, dataCodewordsPerBlock: 48 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 46, dataCodewordsPerBlock: 24 },
                        { numBlocks: 10, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 2, dataCodewordsPerBlock: 15 },
                        { numBlocks: 64, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 152622,
                  versionNumber: 37,
                  alignmentPatternCenters: [6, 28, 54, 80, 106, 132, 158],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 17, dataCodewordsPerBlock: 122 },
                        { numBlocks: 4, dataCodewordsPerBlock: 123 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 29, dataCodewordsPerBlock: 46 },
                        { numBlocks: 14, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 49, dataCodewordsPerBlock: 24 },
                        { numBlocks: 10, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 24, dataCodewordsPerBlock: 15 },
                        { numBlocks: 46, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 158308,
                  versionNumber: 38,
                  alignmentPatternCenters: [6, 32, 58, 84, 110, 136, 162],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 4, dataCodewordsPerBlock: 122 },
                        { numBlocks: 18, dataCodewordsPerBlock: 123 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 13, dataCodewordsPerBlock: 46 },
                        { numBlocks: 32, dataCodewordsPerBlock: 47 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 48, dataCodewordsPerBlock: 24 },
                        { numBlocks: 14, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 42, dataCodewordsPerBlock: 15 },
                        { numBlocks: 32, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 161089,
                  versionNumber: 39,
                  alignmentPatternCenters: [6, 26, 54, 82, 110, 138, 166],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 20, dataCodewordsPerBlock: 117 },
                        { numBlocks: 4, dataCodewordsPerBlock: 118 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 40, dataCodewordsPerBlock: 47 },
                        { numBlocks: 7, dataCodewordsPerBlock: 48 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 43, dataCodewordsPerBlock: 24 },
                        { numBlocks: 22, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 10, dataCodewordsPerBlock: 15 },
                        { numBlocks: 67, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                },
                {
                  infoBits: 167017,
                  versionNumber: 40,
                  alignmentPatternCenters: [6, 30, 58, 86, 114, 142, 170],
                  errorCorrectionLevels: [
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 19, dataCodewordsPerBlock: 118 },
                        { numBlocks: 6, dataCodewordsPerBlock: 119 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 28,
                      ecBlocks: [
                        { numBlocks: 18, dataCodewordsPerBlock: 47 },
                        { numBlocks: 31, dataCodewordsPerBlock: 48 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 34, dataCodewordsPerBlock: 24 },
                        { numBlocks: 34, dataCodewordsPerBlock: 25 }
                      ]
                    },
                    {
                      ecCodewordsPerBlock: 30,
                      ecBlocks: [
                        { numBlocks: 20, dataCodewordsPerBlock: 15 },
                        { numBlocks: 61, dataCodewordsPerBlock: 16 }
                      ]
                    }
                  ]
                }
              ];
            }),
            /* 11 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var BitMatrix_1 = __webpack_require__(0);
              function squareToQuadrilateral(p1, p2, p3, p4) {
                var dx3 = p1.x - p2.x + p3.x - p4.x;
                var dy3 = p1.y - p2.y + p3.y - p4.y;
                if (dx3 === 0 && dy3 === 0) {
                  return {
                    a11: p2.x - p1.x,
                    a12: p2.y - p1.y,
                    a13: 0,
                    a21: p3.x - p2.x,
                    a22: p3.y - p2.y,
                    a23: 0,
                    a31: p1.x,
                    a32: p1.y,
                    a33: 1
                  };
                } else {
                  var dx1 = p2.x - p3.x;
                  var dx2 = p4.x - p3.x;
                  var dy1 = p2.y - p3.y;
                  var dy2 = p4.y - p3.y;
                  var denominator = dx1 * dy2 - dx2 * dy1;
                  var a13 = (dx3 * dy2 - dx2 * dy3) / denominator;
                  var a23 = (dx1 * dy3 - dx3 * dy1) / denominator;
                  return {
                    a11: p2.x - p1.x + a13 * p2.x,
                    a12: p2.y - p1.y + a13 * p2.y,
                    a13,
                    a21: p4.x - p1.x + a23 * p4.x,
                    a22: p4.y - p1.y + a23 * p4.y,
                    a23,
                    a31: p1.x,
                    a32: p1.y,
                    a33: 1
                  };
                }
              }
              function quadrilateralToSquare(p1, p2, p3, p4) {
                var sToQ = squareToQuadrilateral(p1, p2, p3, p4);
                return {
                  a11: sToQ.a22 * sToQ.a33 - sToQ.a23 * sToQ.a32,
                  a12: sToQ.a13 * sToQ.a32 - sToQ.a12 * sToQ.a33,
                  a13: sToQ.a12 * sToQ.a23 - sToQ.a13 * sToQ.a22,
                  a21: sToQ.a23 * sToQ.a31 - sToQ.a21 * sToQ.a33,
                  a22: sToQ.a11 * sToQ.a33 - sToQ.a13 * sToQ.a31,
                  a23: sToQ.a13 * sToQ.a21 - sToQ.a11 * sToQ.a23,
                  a31: sToQ.a21 * sToQ.a32 - sToQ.a22 * sToQ.a31,
                  a32: sToQ.a12 * sToQ.a31 - sToQ.a11 * sToQ.a32,
                  a33: sToQ.a11 * sToQ.a22 - sToQ.a12 * sToQ.a21
                };
              }
              function times(a, b) {
                return {
                  a11: a.a11 * b.a11 + a.a21 * b.a12 + a.a31 * b.a13,
                  a12: a.a12 * b.a11 + a.a22 * b.a12 + a.a32 * b.a13,
                  a13: a.a13 * b.a11 + a.a23 * b.a12 + a.a33 * b.a13,
                  a21: a.a11 * b.a21 + a.a21 * b.a22 + a.a31 * b.a23,
                  a22: a.a12 * b.a21 + a.a22 * b.a22 + a.a32 * b.a23,
                  a23: a.a13 * b.a21 + a.a23 * b.a22 + a.a33 * b.a23,
                  a31: a.a11 * b.a31 + a.a21 * b.a32 + a.a31 * b.a33,
                  a32: a.a12 * b.a31 + a.a22 * b.a32 + a.a32 * b.a33,
                  a33: a.a13 * b.a31 + a.a23 * b.a32 + a.a33 * b.a33
                };
              }
              function extract(image, location2) {
                var qToS = quadrilateralToSquare({ x: 3.5, y: 3.5 }, { x: location2.dimension - 3.5, y: 3.5 }, { x: location2.dimension - 6.5, y: location2.dimension - 6.5 }, { x: 3.5, y: location2.dimension - 3.5 });
                var sToQ = squareToQuadrilateral(location2.topLeft, location2.topRight, location2.alignmentPattern, location2.bottomLeft);
                var transform = times(sToQ, qToS);
                var matrix = BitMatrix_1.BitMatrix.createEmpty(location2.dimension, location2.dimension);
                var mappingFunction = function(x2, y2) {
                  var denominator = transform.a13 * x2 + transform.a23 * y2 + transform.a33;
                  return {
                    x: (transform.a11 * x2 + transform.a21 * y2 + transform.a31) / denominator,
                    y: (transform.a12 * x2 + transform.a22 * y2 + transform.a32) / denominator
                  };
                };
                for (var y = 0; y < location2.dimension; y++) {
                  for (var x = 0; x < location2.dimension; x++) {
                    var xValue = x + 0.5;
                    var yValue = y + 0.5;
                    var sourcePixel = mappingFunction(xValue, yValue);
                    matrix.set(x, y, image.get(Math.floor(sourcePixel.x), Math.floor(sourcePixel.y)));
                  }
                }
                return {
                  matrix,
                  mappingFunction
                };
              }
              exports2.extract = extract;
            }),
            /* 12 */
            /***/
            (function(module2, exports2, __webpack_require__) {
              "use strict";
              Object.defineProperty(exports2, "__esModule", { value: true });
              var MAX_FINDERPATTERNS_TO_SEARCH = 4;
              var MIN_QUAD_RATIO = 0.5;
              var MAX_QUAD_RATIO = 1.5;
              var distance = function(a, b) {
                return Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2));
              };
              function sum(values) {
                return values.reduce(function(a, b) {
                  return a + b;
                });
              }
              function reorderFinderPatterns(pattern1, pattern2, pattern3) {
                var _a, _b, _c, _d;
                var oneTwoDistance = distance(pattern1, pattern2);
                var twoThreeDistance = distance(pattern2, pattern3);
                var oneThreeDistance = distance(pattern1, pattern3);
                var bottomLeft;
                var topLeft;
                var topRight;
                if (twoThreeDistance >= oneTwoDistance && twoThreeDistance >= oneThreeDistance) {
                  _a = [pattern2, pattern1, pattern3], bottomLeft = _a[0], topLeft = _a[1], topRight = _a[2];
                } else if (oneThreeDistance >= twoThreeDistance && oneThreeDistance >= oneTwoDistance) {
                  _b = [pattern1, pattern2, pattern3], bottomLeft = _b[0], topLeft = _b[1], topRight = _b[2];
                } else {
                  _c = [pattern1, pattern3, pattern2], bottomLeft = _c[0], topLeft = _c[1], topRight = _c[2];
                }
                if ((topRight.x - topLeft.x) * (bottomLeft.y - topLeft.y) - (topRight.y - topLeft.y) * (bottomLeft.x - topLeft.x) < 0) {
                  _d = [topRight, bottomLeft], bottomLeft = _d[0], topRight = _d[1];
                }
                return { bottomLeft, topLeft, topRight };
              }
              function computeDimension(topLeft, topRight, bottomLeft, matrix) {
                var moduleSize = (sum(countBlackWhiteRun(topLeft, bottomLeft, matrix, 5)) / 7 + // Divide by 7 since the ratio is 1:1:3:1:1
                sum(countBlackWhiteRun(topLeft, topRight, matrix, 5)) / 7 + sum(countBlackWhiteRun(bottomLeft, topLeft, matrix, 5)) / 7 + sum(countBlackWhiteRun(topRight, topLeft, matrix, 5)) / 7) / 4;
                if (moduleSize < 1) {
                  throw new Error("Invalid module size");
                }
                var topDimension = Math.round(distance(topLeft, topRight) / moduleSize);
                var sideDimension = Math.round(distance(topLeft, bottomLeft) / moduleSize);
                var dimension = Math.floor((topDimension + sideDimension) / 2) + 7;
                switch (dimension % 4) {
                  case 0:
                    dimension++;
                    break;
                  case 2:
                    dimension--;
                    break;
                }
                return { dimension, moduleSize };
              }
              function countBlackWhiteRunTowardsPoint(origin, end, matrix, length) {
                var switchPoints = [{ x: Math.floor(origin.x), y: Math.floor(origin.y) }];
                var steep = Math.abs(end.y - origin.y) > Math.abs(end.x - origin.x);
                var fromX;
                var fromY;
                var toX;
                var toY;
                if (steep) {
                  fromX = Math.floor(origin.y);
                  fromY = Math.floor(origin.x);
                  toX = Math.floor(end.y);
                  toY = Math.floor(end.x);
                } else {
                  fromX = Math.floor(origin.x);
                  fromY = Math.floor(origin.y);
                  toX = Math.floor(end.x);
                  toY = Math.floor(end.y);
                }
                var dx = Math.abs(toX - fromX);
                var dy = Math.abs(toY - fromY);
                var error = Math.floor(-dx / 2);
                var xStep = fromX < toX ? 1 : -1;
                var yStep = fromY < toY ? 1 : -1;
                var currentPixel = true;
                for (var x = fromX, y = fromY; x !== toX + xStep; x += xStep) {
                  var realX = steep ? y : x;
                  var realY = steep ? x : y;
                  if (matrix.get(realX, realY) !== currentPixel) {
                    currentPixel = !currentPixel;
                    switchPoints.push({ x: realX, y: realY });
                    if (switchPoints.length === length + 1) {
                      break;
                    }
                  }
                  error += dy;
                  if (error > 0) {
                    if (y === toY) {
                      break;
                    }
                    y += yStep;
                    error -= dx;
                  }
                }
                var distances = [];
                for (var i = 0; i < length; i++) {
                  if (switchPoints[i] && switchPoints[i + 1]) {
                    distances.push(distance(switchPoints[i], switchPoints[i + 1]));
                  } else {
                    distances.push(0);
                  }
                }
                return distances;
              }
              function countBlackWhiteRun(origin, end, matrix, length) {
                var _a;
                var rise = end.y - origin.y;
                var run = end.x - origin.x;
                var towardsEnd = countBlackWhiteRunTowardsPoint(origin, end, matrix, Math.ceil(length / 2));
                var awayFromEnd = countBlackWhiteRunTowardsPoint(origin, { x: origin.x - run, y: origin.y - rise }, matrix, Math.ceil(length / 2));
                var middleValue = towardsEnd.shift() + awayFromEnd.shift() - 1;
                return (_a = awayFromEnd.concat(middleValue)).concat.apply(_a, towardsEnd);
              }
              function scoreBlackWhiteRun(sequence, ratios) {
                var averageSize = sum(sequence) / sum(ratios);
                var error = 0;
                ratios.forEach(function(ratio, i) {
                  error += Math.pow(sequence[i] - ratio * averageSize, 2);
                });
                return { averageSize, error };
              }
              function scorePattern(point, ratios, matrix) {
                try {
                  var horizontalRun = countBlackWhiteRun(point, { x: -1, y: point.y }, matrix, ratios.length);
                  var verticalRun = countBlackWhiteRun(point, { x: point.x, y: -1 }, matrix, ratios.length);
                  var topLeftPoint = {
                    x: Math.max(0, point.x - point.y) - 1,
                    y: Math.max(0, point.y - point.x) - 1
                  };
                  var topLeftBottomRightRun = countBlackWhiteRun(point, topLeftPoint, matrix, ratios.length);
                  var bottomLeftPoint = {
                    x: Math.min(matrix.width, point.x + point.y) + 1,
                    y: Math.min(matrix.height, point.y + point.x) + 1
                  };
                  var bottomLeftTopRightRun = countBlackWhiteRun(point, bottomLeftPoint, matrix, ratios.length);
                  var horzError = scoreBlackWhiteRun(horizontalRun, ratios);
                  var vertError = scoreBlackWhiteRun(verticalRun, ratios);
                  var diagDownError = scoreBlackWhiteRun(topLeftBottomRightRun, ratios);
                  var diagUpError = scoreBlackWhiteRun(bottomLeftTopRightRun, ratios);
                  var ratioError = Math.sqrt(horzError.error * horzError.error + vertError.error * vertError.error + diagDownError.error * diagDownError.error + diagUpError.error * diagUpError.error);
                  var avgSize = (horzError.averageSize + vertError.averageSize + diagDownError.averageSize + diagUpError.averageSize) / 4;
                  var sizeError = (Math.pow(horzError.averageSize - avgSize, 2) + Math.pow(vertError.averageSize - avgSize, 2) + Math.pow(diagDownError.averageSize - avgSize, 2) + Math.pow(diagUpError.averageSize - avgSize, 2)) / avgSize;
                  return ratioError + sizeError;
                } catch (_a) {
                  return Infinity;
                }
              }
              function recenterLocation(matrix, p) {
                var leftX = Math.round(p.x);
                while (matrix.get(leftX, Math.round(p.y))) {
                  leftX--;
                }
                var rightX = Math.round(p.x);
                while (matrix.get(rightX, Math.round(p.y))) {
                  rightX++;
                }
                var x = (leftX + rightX) / 2;
                var topY = Math.round(p.y);
                while (matrix.get(Math.round(x), topY)) {
                  topY--;
                }
                var bottomY = Math.round(p.y);
                while (matrix.get(Math.round(x), bottomY)) {
                  bottomY++;
                }
                var y = (topY + bottomY) / 2;
                return { x, y };
              }
              function locate(matrix) {
                var finderPatternQuads = [];
                var activeFinderPatternQuads = [];
                var alignmentPatternQuads = [];
                var activeAlignmentPatternQuads = [];
                var _loop_1 = function(y2) {
                  var length_1 = 0;
                  var lastBit = false;
                  var scans = [0, 0, 0, 0, 0];
                  var _loop_2 = function(x2) {
                    var v = matrix.get(x2, y2);
                    if (v === lastBit) {
                      length_1++;
                    } else {
                      scans = [scans[1], scans[2], scans[3], scans[4], length_1];
                      length_1 = 1;
                      lastBit = v;
                      var averageFinderPatternBlocksize = sum(scans) / 7;
                      var validFinderPattern = Math.abs(scans[0] - averageFinderPatternBlocksize) < averageFinderPatternBlocksize && Math.abs(scans[1] - averageFinderPatternBlocksize) < averageFinderPatternBlocksize && Math.abs(scans[2] - 3 * averageFinderPatternBlocksize) < 3 * averageFinderPatternBlocksize && Math.abs(scans[3] - averageFinderPatternBlocksize) < averageFinderPatternBlocksize && Math.abs(scans[4] - averageFinderPatternBlocksize) < averageFinderPatternBlocksize && !v;
                      var averageAlignmentPatternBlocksize = sum(scans.slice(-3)) / 3;
                      var validAlignmentPattern = Math.abs(scans[2] - averageAlignmentPatternBlocksize) < averageAlignmentPatternBlocksize && Math.abs(scans[3] - averageAlignmentPatternBlocksize) < averageAlignmentPatternBlocksize && Math.abs(scans[4] - averageAlignmentPatternBlocksize) < averageAlignmentPatternBlocksize && v;
                      if (validFinderPattern) {
                        var endX_1 = x2 - scans[3] - scans[4];
                        var startX_1 = endX_1 - scans[2];
                        var line = { startX: startX_1, endX: endX_1, y: y2 };
                        var matchingQuads = activeFinderPatternQuads.filter(function(q) {
                          return startX_1 >= q.bottom.startX && startX_1 <= q.bottom.endX || endX_1 >= q.bottom.startX && startX_1 <= q.bottom.endX || startX_1 <= q.bottom.startX && endX_1 >= q.bottom.endX && (scans[2] / (q.bottom.endX - q.bottom.startX) < MAX_QUAD_RATIO && scans[2] / (q.bottom.endX - q.bottom.startX) > MIN_QUAD_RATIO);
                        });
                        if (matchingQuads.length > 0) {
                          matchingQuads[0].bottom = line;
                        } else {
                          activeFinderPatternQuads.push({ top: line, bottom: line });
                        }
                      }
                      if (validAlignmentPattern) {
                        var endX_2 = x2 - scans[4];
                        var startX_2 = endX_2 - scans[3];
                        var line = { startX: startX_2, y: y2, endX: endX_2 };
                        var matchingQuads = activeAlignmentPatternQuads.filter(function(q) {
                          return startX_2 >= q.bottom.startX && startX_2 <= q.bottom.endX || endX_2 >= q.bottom.startX && startX_2 <= q.bottom.endX || startX_2 <= q.bottom.startX && endX_2 >= q.bottom.endX && (scans[2] / (q.bottom.endX - q.bottom.startX) < MAX_QUAD_RATIO && scans[2] / (q.bottom.endX - q.bottom.startX) > MIN_QUAD_RATIO);
                        });
                        if (matchingQuads.length > 0) {
                          matchingQuads[0].bottom = line;
                        } else {
                          activeAlignmentPatternQuads.push({ top: line, bottom: line });
                        }
                      }
                    }
                  };
                  for (var x = -1; x <= matrix.width; x++) {
                    _loop_2(x);
                  }
                  finderPatternQuads.push.apply(finderPatternQuads, activeFinderPatternQuads.filter(function(q) {
                    return q.bottom.y !== y2 && q.bottom.y - q.top.y >= 2;
                  }));
                  activeFinderPatternQuads = activeFinderPatternQuads.filter(function(q) {
                    return q.bottom.y === y2;
                  });
                  alignmentPatternQuads.push.apply(alignmentPatternQuads, activeAlignmentPatternQuads.filter(function(q) {
                    return q.bottom.y !== y2;
                  }));
                  activeAlignmentPatternQuads = activeAlignmentPatternQuads.filter(function(q) {
                    return q.bottom.y === y2;
                  });
                };
                for (var y = 0; y <= matrix.height; y++) {
                  _loop_1(y);
                }
                finderPatternQuads.push.apply(finderPatternQuads, activeFinderPatternQuads.filter(function(q) {
                  return q.bottom.y - q.top.y >= 2;
                }));
                alignmentPatternQuads.push.apply(alignmentPatternQuads, activeAlignmentPatternQuads);
                var finderPatternGroups = finderPatternQuads.filter(function(q) {
                  return q.bottom.y - q.top.y >= 2;
                }).map(function(q) {
                  var x = (q.top.startX + q.top.endX + q.bottom.startX + q.bottom.endX) / 4;
                  var y2 = (q.top.y + q.bottom.y + 1) / 2;
                  if (!matrix.get(Math.round(x), Math.round(y2))) {
                    return;
                  }
                  var lengths = [q.top.endX - q.top.startX, q.bottom.endX - q.bottom.startX, q.bottom.y - q.top.y + 1];
                  var size = sum(lengths) / lengths.length;
                  var score = scorePattern({ x: Math.round(x), y: Math.round(y2) }, [1, 1, 3, 1, 1], matrix);
                  return { score, x, y: y2, size };
                }).filter(function(q) {
                  return !!q;
                }).sort(function(a, b) {
                  return a.score - b.score;
                }).map(function(point, i, finderPatterns) {
                  if (i > MAX_FINDERPATTERNS_TO_SEARCH) {
                    return null;
                  }
                  var otherPoints = finderPatterns.filter(function(p, ii) {
                    return i !== ii;
                  }).map(function(p) {
                    return { x: p.x, y: p.y, score: p.score + Math.pow(p.size - point.size, 2) / point.size, size: p.size };
                  }).sort(function(a, b) {
                    return a.score - b.score;
                  });
                  if (otherPoints.length < 2) {
                    return null;
                  }
                  var score = point.score + otherPoints[0].score + otherPoints[1].score;
                  return { points: [point].concat(otherPoints.slice(0, 2)), score };
                }).filter(function(q) {
                  return !!q;
                }).sort(function(a, b) {
                  return a.score - b.score;
                });
                if (finderPatternGroups.length === 0) {
                  return null;
                }
                var _a = reorderFinderPatterns(finderPatternGroups[0].points[0], finderPatternGroups[0].points[1], finderPatternGroups[0].points[2]), topRight = _a.topRight, topLeft = _a.topLeft, bottomLeft = _a.bottomLeft;
                var alignment = findAlignmentPattern(matrix, alignmentPatternQuads, topRight, topLeft, bottomLeft);
                var result = [];
                if (alignment) {
                  result.push({
                    alignmentPattern: { x: alignment.alignmentPattern.x, y: alignment.alignmentPattern.y },
                    bottomLeft: { x: bottomLeft.x, y: bottomLeft.y },
                    dimension: alignment.dimension,
                    topLeft: { x: topLeft.x, y: topLeft.y },
                    topRight: { x: topRight.x, y: topRight.y }
                  });
                }
                var midTopRight = recenterLocation(matrix, topRight);
                var midTopLeft = recenterLocation(matrix, topLeft);
                var midBottomLeft = recenterLocation(matrix, bottomLeft);
                var centeredAlignment = findAlignmentPattern(matrix, alignmentPatternQuads, midTopRight, midTopLeft, midBottomLeft);
                if (centeredAlignment) {
                  result.push({
                    alignmentPattern: { x: centeredAlignment.alignmentPattern.x, y: centeredAlignment.alignmentPattern.y },
                    bottomLeft: { x: midBottomLeft.x, y: midBottomLeft.y },
                    topLeft: { x: midTopLeft.x, y: midTopLeft.y },
                    topRight: { x: midTopRight.x, y: midTopRight.y },
                    dimension: centeredAlignment.dimension
                  });
                }
                if (result.length === 0) {
                  return null;
                }
                return result;
              }
              exports2.locate = locate;
              function findAlignmentPattern(matrix, alignmentPatternQuads, topRight, topLeft, bottomLeft) {
                var _a;
                var dimension;
                var moduleSize;
                try {
                  _a = computeDimension(topLeft, topRight, bottomLeft, matrix), dimension = _a.dimension, moduleSize = _a.moduleSize;
                } catch (e) {
                  return null;
                }
                var bottomRightFinderPattern = {
                  x: topRight.x - topLeft.x + bottomLeft.x,
                  y: topRight.y - topLeft.y + bottomLeft.y
                };
                var modulesBetweenFinderPatterns = (distance(topLeft, bottomLeft) + distance(topLeft, topRight)) / 2 / moduleSize;
                var correctionToTopLeft = 1 - 3 / modulesBetweenFinderPatterns;
                var expectedAlignmentPattern = {
                  x: topLeft.x + correctionToTopLeft * (bottomRightFinderPattern.x - topLeft.x),
                  y: topLeft.y + correctionToTopLeft * (bottomRightFinderPattern.y - topLeft.y)
                };
                var alignmentPatterns = alignmentPatternQuads.map(function(q) {
                  var x = (q.top.startX + q.top.endX + q.bottom.startX + q.bottom.endX) / 4;
                  var y = (q.top.y + q.bottom.y + 1) / 2;
                  if (!matrix.get(Math.floor(x), Math.floor(y))) {
                    return;
                  }
                  var lengths = [q.top.endX - q.top.startX, q.bottom.endX - q.bottom.startX, q.bottom.y - q.top.y + 1];
                  var size = sum(lengths) / lengths.length;
                  var sizeScore = scorePattern({ x: Math.floor(x), y: Math.floor(y) }, [1, 1, 1], matrix);
                  var score = sizeScore + distance({ x, y }, expectedAlignmentPattern);
                  return { x, y, score };
                }).filter(function(v) {
                  return !!v;
                }).sort(function(a, b) {
                  return a.score - b.score;
                });
                var alignmentPattern = modulesBetweenFinderPatterns >= 15 && alignmentPatterns.length ? alignmentPatterns[0] : expectedAlignmentPattern;
                return { alignmentPattern, dimension };
              }
            })
            /******/
          ])["default"]
        );
      });
    }
  });

  // ui/resume-state.js
  var key = "cixnet-mobile-view";
  var tabs = /* @__PURE__ */ new Set(["contacts", "browse", "announces", "groups"]);
  function isAddress(value) {
    return typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
  }
  function readView(storage) {
    try {
      const value = JSON.parse(storage.getItem(key));
      if (!value || !isAddress(value.owner) || !tabs.has(value.tab)) return null;
      return {
        owner: value.owner,
        tab: value.tab,
        peer: isAddress(value.peer) ? value.peer : null
      };
    } catch {
      return null;
    }
  }
  function saveView(storage, model2) {
    try {
      if (!model2.active) storage.removeItem(key);
      else
        storage.setItem(
          key,
          JSON.stringify({
            owner: model2.active.id,
            tab: model2.tab,
            peer: model2.conversation
          })
        );
    } catch {
    }
  }

  // ui/contact-unread.js
  init_core();
  function showContactUnread() {
    const total = Object.values(model.chatPreferences || {}).reduce(
      (sum, preference) => sum + (preference.unread || 0),
      0
    );
    for (const button of document.querySelectorAll('[data-tab="contacts"]')) {
      let badge = button.querySelector(".contact-tab-unread");
      if (!total) {
        badge?.remove();
        continue;
      }
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "chat-unread contact-tab-unread";
        button.append(badge);
      }
      badge.textContent = total > 99 ? "99+" : String(total);
      badge.setAttribute("aria-label", `${total} unread messages`);
    }
  }
  async function refreshContactUnread() {
    const owner = model.active?.id;
    if (!owner) return;
    const result = await api("messaging/history", { owner, unread_only: true });
    if (model.active?.id !== owner) return;
    model.chatPreferences = result.preferences || {};
    showContactUnread();
  }

  // ui/attachments-ui.js
  init_core();

  // ui/downloads.js
  init_core();
  var nativePort;
  var activeDialog;
  var pending = /* @__PURE__ */ new Map();
  function progress(name, received, total, phase = "Downloading") {
    if (!activeDialog) {
      activeDialog = document.createElement("dialog");
      const title = document.createElement("p");
      const bar2 = document.createElement("progress");
      const close = document.createElement("button");
      close.textContent = "Hide";
      close.onclick = () => activeDialog.close();
      activeDialog.append(title, bar2, close);
      document.body.append(activeDialog);
      activeDialog.showModal();
    }
    activeDialog.querySelector("p").textContent = `${phase}: ${name}${total ? ` \xB7 ${Math.min(100, Math.floor(received / total * 100))}%` : "\u2026"}`;
    const bar = activeDialog.querySelector("progress");
    bar.max = total || 1;
    if (total) bar.value = received;
    else bar.removeAttribute("value");
  }
  function downloadProgress(name, received, total) {
    progress(name || "File", received || 0, total || 0);
  }
  function finishDownload(error) {
    activeDialog?.remove();
    activeDialog = null;
    if (error) showToast(error);
  }
  function nativeRequest(message) {
    return new Promise((resolve, reject) => {
      const request = crypto.randomUUID();
      const timeout = setTimeout(() => {
        pending.delete(request);
        reject(new Error("Android did not finish saving the file"));
      }, 3e4);
      pending.set(request, (reply) => {
        clearTimeout(timeout);
        reply.error ? reject(new Error(reply.error)) : resolve(reply);
      });
      try {
        nativePort.postMessage(JSON.stringify({ ...message, request }));
      } catch (error) {
        clearTimeout(timeout);
        pending.delete(request);
        reject(error);
      }
    });
  }
  function initDownloads() {
    addEventListener("message", (event) => {
      const token = document.documentElement.dataset.downloadToken;
      if (!token || event.data !== token || !event.ports?.length) return;
      nativePort?.close();
      nativePort = event.ports[0];
      delete document.documentElement.dataset.downloadToken;
      nativePort.onmessage = ({ data }) => {
        const reply = JSON.parse(data);
        pending.get(reply.request)?.(reply);
        pending.delete(reply.request);
      };
      nativePort.start();
    });
  }
  async function saveBlob(blob, name = "download") {
    const id = crypto.randomUUID();
    try {
      if (nativePort) {
        progress(name, 0, blob.size, "Saving to Downloads/ciXnet");
        await nativeRequest({
          action: "begin",
          id,
          name,
          mime: blob.type,
          size: blob.size
        });
        for (let offset = 0; offset < blob.size; offset += 32768) {
          const bytes = new Uint8Array(
            await blob.slice(offset, offset + 32768).arrayBuffer()
          );
          await nativeRequest({
            action: "chunk",
            id,
            data: btoa(String.fromCharCode(...bytes))
          });
          progress(
            name,
            offset + bytes.length,
            blob.size,
            "Saving to Downloads/ciXnet"
          );
        }
        await nativeRequest({ action: "finish", id });
        showToast("Saved to Downloads/ciXnet");
      } else {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3e4);
      }
    } catch (error) {
      if (nativePort)
        await nativeRequest({ action: "cancel", id }).catch(() => {
        });
      showToast(error.message);
      throw error;
    } finally {
      finishDownload();
    }
  }
  function offerPhotoSave(image, load, name) {
    image.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      const dialog2 = document.createElement("dialog");
      const save = document.createElement("button");
      save.textContent = "Save photo";
      const cancel = document.createElement("button");
      cancel.textContent = "Cancel";
      cancel.onclick = () => dialog2.close();
      save.onclick = async () => {
        dialog2.close();
        let blob;
        try {
          blob = await load();
        } catch (error) {
          showToast(error.message);
          return;
        }
        await saveBlob(blob, name).catch(() => {
        });
      };
      dialog2.onclose = () => dialog2.remove();
      dialog2.append(save, cancel);
      document.body.append(dialog2);
      dialog2.showModal();
    });
  }

  // ui/codec2-format.js
  var codec2Modes = Object.freeze({
    1: { name: "450PWB", bytes: 3, samples: 640, rate: 16e3 },
    2: { name: "450", bytes: 3, samples: 320, rate: 8e3 },
    3: { name: "700C", bytes: 4, samples: 320, rate: 8e3 },
    4: { name: "1200", bytes: 6, samples: 320, rate: 8e3 },
    5: { name: "1300", bytes: 7, samples: 320, rate: 8e3 },
    6: { name: "1400", bytes: 7, samples: 320, rate: 8e3 },
    7: { name: "1600", bytes: 8, samples: 320, rate: 8e3 },
    8: { name: "2400", bytes: 6, samples: 160, rate: 8e3 },
    9: { name: "3200", bytes: 8, samples: 160, rate: 8e3 }
  });
  function codec2Format(mode, length) {
    const format = codec2Modes[mode];
    if (!Object.prototype.hasOwnProperty.call(codec2Modes, mode))
      throw new Error("Unknown Codec2 audio mode");
    if (!Number.isInteger(length) || length <= 0 || length % format.bytes)
      throw new Error("The Codec2 recording has an incomplete frame");
    const samples = length / format.bytes * format.samples;
    if (samples > format.rate * 300)
      throw new Error("Codec2 playback supports recordings up to five minutes");
    return { ...format, samples };
  }
  function pcmWave(pcm, rate) {
    const bytes = new Uint8Array(44 + pcm.byteLength);
    const view = new DataView(bytes.buffer);
    const text = (offset, value) => bytes.set(new TextEncoder().encode(value), offset);
    text(0, "RIFF");
    view.setUint32(4, 36 + pcm.byteLength, true);
    text(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, "data");
    view.setUint32(40, pcm.byteLength, true);
    bytes.set(pcm, 44);
    return new Blob([bytes], { type: "audio/wav" });
  }

  // ui/codec2-audio.js
  async function decodeCodec2(blob, mode, signal) {
    const format = codec2Format(mode, blob.size);
    const buffer = await blob.arrayBuffer();
    if (signal?.aborted) throw new Error("Voice loading cancelled");
    return new Promise((resolve, reject) => {
      const worker = new Worker("codec2-worker.js");
      let settled = false;
      const finish = (error, pcm) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer3);
        signal?.removeEventListener("abort", abort);
        worker.terminate();
        if (error) reject(new Error(error));
        else resolve(pcmWave(new Uint8Array(pcm), format.rate));
      };
      const abort = () => finish("Voice loading cancelled");
      const timer3 = setTimeout(() => finish("Codec2 decoding timed out"), 3e4);
      signal?.addEventListener("abort", abort, { once: true });
      worker.onerror = () => finish("Could not load the Codec2 decoder");
      worker.onmessage = ({ data }) => finish(data.error, data.pcm);
      worker.postMessage({ buffer, mode: format.name, samples: format.samples }, [
        buffer
      ]);
    });
  }

  // ui/attachments-ui.js
  var MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
  function fittedDimensions(width, height, maxEdge) {
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale))
    };
  }
  async function reduceImage(file, maxEdge) {
    const bitmap = await createImageBitmap(file);
    try {
      const size = fittedDimensions(bitmap.width, bitmap.height, maxEdge);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      canvas.getContext("2d").drawImage(bitmap, 0, 0, size.width, size.height);
      const blob = await new Promise(
        (resolve) => canvas.toBlob(resolve, "image/webp", 0.8)
      );
      if (!blob) throw new Error("This image could not be reduced.");
      const extension = blob.type === "image/webp" ? "webp" : "png";
      if (blob.size >= file.size && Math.max(bitmap.width, bitmap.height) <= maxEdge)
        return file;
      return new File(
        [blob],
        `${file.name.replace(/\.[^.]+$/, "")}.${extension}`,
        { type: blob.type }
      );
    } finally {
      bitmap.close();
    }
  }
  function formatSize(bytes) {
    return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  }
  function validateSelection(files) {
    if (files.length > 8) throw new Error("Choose at most 8 attachments.");
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_ATTACHMENT_BYTES)
      throw new Error("Attachments must total at most 8 MiB per message.");
  }
  function encodeFile(file, image, audio) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
      reader.onload = () => resolve({
        name: file.name,
        data: reader.result.split(",")[1],
        image,
        ...audio != null ? { audio } : {}
      });
      reader.readAsDataURL(file);
    });
  }
  async function fetchAttachment(owner, message, position) {
    const response = await apiResponse("messaging/attachment", {
      owner,
      message,
      position
    });
    if (!response.ok)
      throw new Error((await response.json()).error || "Attachment unavailable");
    return response.blob();
  }
  var previewURLs = [];
  var audioPlayers = [];
  var audioLoads = /* @__PURE__ */ new Map();
  function clearAttachmentPreviews(root = null) {
    const belongs = (row) => !root || root === row || root.contains(row);
    for (const [row, controller] of audioLoads) {
      if (belongs(row)) {
        controller.abort();
        audioLoads.delete(row);
      }
    }
    audioPlayers = audioPlayers.filter((player) => {
      if (!belongs(player)) return true;
      player.pause();
      player.removeAttribute("src");
      player.load();
      return false;
    });
    previewURLs = previewURLs.filter(({ url, row }) => {
      if (!belongs(row)) return true;
      URL.revokeObjectURL(url);
      return false;
    });
  }
  function attachmentView(owner, message, item) {
    const row = document.createElement("div");
    row.className = "attachment";
    const label = document.createElement("span");
    label.textContent = `${item.name} \xB7 ${formatSize(item.size)}`;
    const download = document.createElement("button");
    download.type = "button";
    download.textContent = "Download";
    const error = document.createElement("small");
    error.className = "error";
    async function load(button, preview) {
      button.disabled = true;
      error.textContent = "";
      try {
        const blob = await fetchAttachment(owner, message, item.position);
        if (!row.isConnected) return;
        if (preview) {
          const url = URL.createObjectURL(blob);
          previewURLs.push({ url, row });
          const image = document.createElement("img");
          image.alt = item.name;
          image.className = "message-image";
          image.src = url;
          offerPhotoSave(image, async () => blob, item.name);
          row.append(image);
          button.remove();
        } else {
          await saveBlob(blob, item.name);
        }
      } catch (failure) {
        error.textContent = failure.message;
      } finally {
        button.disabled = false;
      }
    }
    download.onclick = () => load(download, false);
    row.append(label, download);
    if (item.image) {
      const preview = document.createElement("button");
      preview.type = "button";
      preview.textContent = "Show image";
      preview.onclick = () => load(preview, true);
      row.append(preview);
    }
    if (item.audio != null) appendVoiceControls(row, error, owner, message, item);
    row.append(error);
    return row;
  }
  function appendVoiceControls(row, error, owner, message, item) {
    if (item.audio === 16 || codec2Modes[item.audio]) {
      const play = document.createElement("button");
      play.type = "button";
      play.textContent = "Load voice message";
      play.onclick = async () => {
        if (play.disabled) return;
        play.disabled = true;
        play.textContent = "Loading voice message\u2026";
        error.textContent = "";
        const controller = new AbortController();
        audioLoads.set(row, controller);
        try {
          let blob = await fetchAttachment(owner, message, item.position);
          if (!row.isConnected || controller.signal.aborted) return;
          if (codec2Modes[item.audio]) {
            play.textContent = "Decoding voice message\u2026";
            blob = await decodeCodec2(blob, item.audio, controller.signal);
          }
          if (!row.isConnected || controller.signal.aborted) return;
          appendPlayer(row, error, blob);
          play.remove();
        } catch (failure) {
          if (row.isConnected) error.textContent = failure.message;
          play.textContent = "Load voice message";
          play.disabled = false;
        } finally {
          audioLoads.delete(row);
        }
      };
      row.append(play);
    } else {
      const format = document.createElement("small");
      format.textContent = `LXMF audio mode ${item.audio} \xB7 download to play in a compatible client`;
      row.append(format);
    }
  }
  function appendPlayer(row, error, blob) {
    const player = document.createElement("audio");
    player.controls = true;
    player.preload = "metadata";
    player.setAttribute("aria-label", "Voice message");
    player.onplay = () => {
      audioPlayers.forEach((other) => {
        if (other !== player) other.pause();
      });
    };
    player.onerror = () => {
      if (row.isConnected)
        error.textContent = "This device could not play the voice message. You can still download it.";
    };
    const url = URL.createObjectURL(blob);
    previewURLs.push({ url, row });
    audioPlayers.push(player);
    player.src = url;
    row.append(player);
  }

  // ui/updates-ui.js
  init_core();
  var dialog;
  var shownVersion = "";
  var latest;
  var manualPending = false;
  function initUpdates() {
    dialog = document.createElement("dialog");
    dialog.id = "update-dialog";
    dialog.innerHTML = `<div class="dialog-top"><h2>ciXnet update</h2><button data-close aria-label="Close">\xD7</button></div>
    <p class="update-version"></p><p class="update-status" role="status"></p>
    <progress class="update-progress" max="100" hidden></progress>
    <p><a class="update-release" target="_blank" rel="noopener noreferrer">Release notes on GitHub</a></p>
    <p class="update-install-note"></p><button type="button" class="primary update-action">Download update</button>
    <button type="button" data-close>Later</button>`;
    document.body.append(dialog);
    dialog.addEventListener("close", () => {
      api("updates/dismiss", {}).catch(() => {
      });
    });
    dialog.querySelector(".update-action").onclick = async () => {
      const button = dialog.querySelector(".update-action");
      button.disabled = true;
      try {
        const install = ["ready", "installing"].includes(latest.phase);
        renderUpdate(
          await api(install ? "updates/install" : "updates/download", {})
        );
      } catch (error) {
        showToast(error.message);
        button.disabled = false;
      }
    };
    $("updates-check").onclick = async () => {
      manualPending = true;
      try {
        renderUpdate(await api("updates/check", {}), true);
        $("updates-status").textContent = "Checking GitHub\u2026";
      } catch (error) {
        manualPending = false;
        showToast(error.message);
      }
    };
  }
  function renderUpdate(status, manual = false) {
    if (!status || !dialog) return;
    latest = status;
    const version = status.release?.version;
    $("updates-status").textContent = status.error ? `Update check: ${status.error}` : status.phase === "checking" ? "Checking GitHub\u2026" : status.available ? `Version ${version} is available. Installed: ${status.current}.` : status.checked ? `Installed: ${status.current}. Last checked ${new Date(status.checked * 1e3).toLocaleString()}.` : `Installed: ${status.current}. No check yet.`;
    if (!status.available) {
      if (!manual && status.phase !== "checking") manualPending = false;
      return;
    }
    const action = dialog.querySelector(".update-action");
    const progress2 = dialog.querySelector(".update-progress");
    dialog.querySelector(".update-version").textContent = `Version ${version} is available. You have ${status.current}.`;
    dialog.querySelector(".update-release").href = status.release.url;
    const downloading = status.phase === "downloading";
    progress2.hidden = !downloading;
    progress2.value = status.release.asset ? 100 * status.downloaded / status.release.asset.size : 0;
    dialog.querySelector(".update-status").textContent = status.error || (downloading ? `Downloading\u2026 ${Math.round(progress2.value)}%` : status.phase === "ready" ? "Download verified. Ready to install." : status.phase === "installing" ? "Installer requested." : "Download when you are ready.");
    action.hidden = !status.canInstall || !status.release.asset;
    action.disabled = downloading || status.phase === "checking" || status.phase === "installing" && status.platform !== "android";
    action.textContent = ["ready", "installing"].includes(status.phase) ? "Install update" : "Download update";
    dialog.querySelector(".update-install-note").textContent = !status.canInstall ? "Get the update from the release page. Source installations are updated manually." : status.platform === "android" ? "Android will ask you to confirm installation. Your identities and messages stay on the device." : "Installing closes and restarts ciXnet. Your data folder stays in place; the previous application is kept beside the new one.";
    const explicit = manual || manualPending;
    const prompt = explicit || status.enabled && status.dismissed !== version && shownVersion !== version;
    if (prompt && (explicit || !document.querySelector("dialog[open]"))) {
      manualPending = false;
      shownVersion = version;
      showDialog(dialog.id);
    }
  }

  // ui/app.js
  init_dialogs();

  // ui/groups-ui.js
  init_saved_drafts();

  // ui/message-dates.js
  function dayKey(timestamp) {
    const date = new Date(timestamp * 1e3);
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  }
  function dayLabel(timestamp, now = /* @__PURE__ */ new Date()) {
    if (dayKey(timestamp) === dayKey(now.getTime() / 1e3)) return "Today";
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (dayKey(timestamp) === dayKey(yesterday.getTime() / 1e3))
      return "Yesterday";
    const date = new Date(timestamp * 1e3);
    return date.toLocaleDateString(void 0, {
      month: "short",
      day: "numeric",
      ...date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}
    });
  }
  function dateSeparator(timestamp) {
    const row = document.createElement("div");
    row.className = "message-date";
    const time = document.createElement("time");
    time.dateTime = new Date(timestamp * 1e3).toISOString();
    time.textContent = dayLabel(timestamp);
    row.append(time);
    return row;
  }

  // ui/group-message.js
  init_core();
  function renderGroupHistory(log, room, history2) {
    if (log.dataset.room === room && log.dataset.history === history2) return;
    const changedRoom = log.dataset.room !== room;
    const top = log.scrollTop;
    const atBottom = log.scrollHeight - top - log.clientHeight < 40;
    log.innerHTML = history2;
    log.dataset.room = room;
    log.dataset.history = history2;
    log.scrollTop = changedRoom || atBottom ? log.scrollHeight : top;
  }
  function groupMessage(message) {
    const time = escapeHTML(
      new Date(message.received * 1e3).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      })
    );
    const body = escapeHTML(message.body);
    const pending2 = message.confirmed === 0 ? `<small class="muted">Awaiting hub confirmation</small>` : "";
    if (message.kind === 21) {
      return `<aside class="group-notice" role="note"><span class="group-notice-label">Notice</span><time>${time}</time><p>${body}</p>${pending2}</aside>`;
    }
    const name = escapeHTML(message.nick || message.sender.slice(0, 8));
    if (message.kind === 22) {
      return `<article class="group-action"><time>${time}</time><p><em>${name} ${body}</em></p>${pending2}</article>`;
    }
    return `<article class="group-message"><strong>${name}</strong><time>${time}</time><p>${body}</p>${pending2}</article>`;
  }
  function latestNotices(messages) {
    const seen = /* @__PURE__ */ new Set();
    return [...messages].reverse().filter((message) => {
      if (message.kind !== 21) return true;
      const key2 = JSON.stringify([message.room, message.sender, message.body]);
      if (seen.has(key2)) return false;
      seen.add(key2);
      return true;
    }).reverse();
  }

  // ui/groups-ui.js
  init_core();

  // ui/group-directory.js
  function publicRooms(entries = []) {
    const rooms = /* @__PURE__ */ new Map();
    for (const entry of entries) {
      const name = entry.name?.trim().toLowerCase();
      if (name && !rooms.has(name)) rooms.set(name, { ...entry, name });
    }
    return [...rooms.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  function directoryNotice(message, rooms) {
    if (message.kind !== 21 || typeof message.body !== "string") return false;
    const text = message.body.trim();
    if (text === "No public rooms registered" || text.startsWith("Registered public rooms:"))
      return true;
    return rooms.some(
      (room) => text === room.name || text === `${room.name} - ${room.topic}`
    );
  }
  function roomMatches(room, query) {
    return `${room.name} ${room.topic || ""}`.toLowerCase().includes(query.trim().toLowerCase());
  }
  function hubMatches(hub, query) {
    return `${hub.name} ${hub.address}`.toLowerCase().includes(query) || (hub.rooms || []).some((name) => roomMatches({ name }, query)) || publicRooms(hub.availableRooms).some((room) => roomMatches(room, query));
  }
  function joinedRooms(hubs, query = "") {
    const entries = [];
    for (const hub of hubs) {
      if (hub.saved === false) continue;
      for (const room of new Set(hub.rooms || [])) {
        if (!`${room} ${hub.name}`.toLowerCase().includes(query.toLowerCase()))
          continue;
        entries.push({ hub, room, unread: hub.unread?.[room] || 0 });
      }
    }
    return entries.sort(
      (a, b) => (b.hub.activity?.[b.room] || 0) - (a.hub.activity?.[a.room] || 0) || a.room.localeCompare(b.room) || a.hub.name.localeCompare(b.hub.name)
    );
  }

  // ui/groups-ui.js
  var roomDrafts = savedDrafts();
  var directoryVisible = false;
  var selectedHub = null;
  var selectedRoom = null;
  var currentOwner = null;
  var busy = false;
  var signature = "";
  var renderEpoch = 0;
  function resetGroups() {
    roomDrafts.clear();
    selectedHub = selectedRoom = currentOwner = null;
    signature = "";
    directoryVisible = false;
    showGroupUnread([]);
    $("groups-detail").replaceChildren();
  }
  function leaveGroups() {
    directoryVisible = false;
    signature = "";
    if ($("group-manage")) $("group-manage").open = false;
  }
  function showGroupUnread(hubs) {
    const total = joinedRooms(hubs).reduce((sum, entry) => sum + entry.unread, 0);
    for (const button of document.querySelectorAll('[data-tab="groups"]')) {
      button.querySelector(".group-tab-unread")?.remove();
      if (!total) continue;
      const badge = document.createElement("span");
      badge.className = "group-unread group-tab-unread";
      badge.textContent = total > 99 ? "99+" : String(total);
      badge.setAttribute("aria-label", `${total} unread group messages`);
      button.append(badge);
    }
  }
  async function refreshGroupUnread() {
    const owner = model.active?.id;
    if (!owner) return;
    const result = await api("groups/status", { owner, directory: false });
    if (model.active?.id === owner) showGroupUnread(result.hubs);
  }
  async function perform(path, body) {
    if (busy || !model.active) return;
    busy = true;
    const owner = model.active.id;
    $("groups-detail").setAttribute("aria-busy", "true");
    try {
      await api("groups/" + path, { owner, ...body });
    } catch (error) {
      if (model.active?.id === owner) showToast(error.message);
      return false;
    } finally {
      busy = false;
      $("groups-detail").removeAttribute("aria-busy");
    }
    if (model.active?.id !== owner) return false;
    signature = "";
    await renderGroups().catch((error) => showToast(error.message));
    return true;
  }
  async function renderGroups() {
    if (model.tab !== "groups" || !model.active) return;
    const epoch = ++renderEpoch;
    const owner = model.active.id;
    if (currentOwner !== owner) {
      resetGroups();
      currentOwner = owner;
    }
    const result = await api("groups/status", {
      owner,
      hub: selectedHub,
      room: selectedRoom,
      directory: directoryVisible,
      read: !!selectedRoom && document.visibilityState === "visible" && !!$("group-messages")?.getClientRects().length
    });
    if (model.active?.id !== owner || model.tab !== "groups" || epoch !== renderEpoch)
      return;
    showGroupUnread(result.hubs);
    const query = $("search").value.trim().toLowerCase();
    const discovered = directoryVisible ? model.network.announces.filter((a) => a.kind === "group") : [];
    const next = JSON.stringify([
      result,
      discovered,
      selectedHub,
      selectedRoom,
      query,
      busy,
      directoryVisible
    ]);
    if (next === signature) return;
    signature = next;
    const { all, saved } = renderGroupList(result, discovered, query);
    renderGroupPanel(owner, result, all, saved, query);
  }
  function renderGroupList(result, discovered, query) {
    const list = $("list-content");
    const firstRender = !list.querySelector(".group-list-tools");
    const listScroll = list.scrollTop;
    list.replaceChildren();
    const all = new Map(
      discovered.map((h) => [
        h.address,
        {
          address: h.address,
          name: h.display_name || "RRC hub",
          rooms: [],
          phase: "available"
        }
      ])
    );
    for (const hub of result.hubs) all.set(hub.address, hub);
    const saved = new Set(
      result.hubs.filter((h) => h.saved !== false).map((h) => h.address)
    );
    appendGroupToolbar(list);
    appendJoinedRooms(list, result.hubs, query);
    if (directoryVisible) {
      appendRoomFetch(list, result, all);
      appendHubList(list, all, saved, query);
    }
    list.scrollTop = firstRender ? 0 : listScroll;
    return { all, saved };
  }
  function appendGroupToolbar(list) {
    const toolbar = document.createElement("div");
    toolbar.className = "group-list-tools";
    const directoryButton = document.createElement("button");
    directoryButton.textContent = directoryVisible ? "Hide channels" : "List channels";
    directoryButton.setAttribute("aria-expanded", String(directoryVisible));
    directoryButton.onclick = () => {
      directoryVisible = !directoryVisible;
      if (directoryVisible) showGroupContent();
      if ($("group-manage") && !selectedHub)
        $("group-manage").open = directoryVisible;
      signature = "";
      renderGroups().catch((e) => showToast(e.message));
    };
    toolbar.append(directoryButton);
    list.append(toolbar);
  }
  function appendJoinedRooms(list, hubs, query) {
    const joined = joinedRooms(hubs, query);
    for (const { hub, room, unread } of joined) {
      const entry = document.createElement("button");
      entry.className = "browser-site group-room group-joined-room";
      entry.classList.toggle(
        "entry-selected",
        hub.address === selectedHub && room === selectedRoom
      );
      entry.classList.toggle("has-unread", unread > 0);
      entry.innerHTML = `<span class="group-room-label"><strong>#${escapeHTML(room.replace(/^#\s*/, ""))}</strong><small>${escapeHTML(hub.name)}</small></span>${unread ? `<span class="group-unread" aria-label="${unread} unread messages">${unread > 99 ? "99+" : unread}</span>` : ""}`;
      entry.onclick = () => {
        showGroupContent();
        selectedHub = hub.address;
        selectedRoom = room;
        directoryVisible = false;
        if ($("group-manage")) $("group-manage").open = false;
        signature = "";
        renderGroups().catch((e) => showToast(e.message));
      };
      list.append(entry);
    }
    if (!joined.length) {
      const empty = document.createElement("p");
      empty.className = "list-empty";
      empty.textContent = query ? "No joined channels match." : "No joined channels. Choose List channels to find one.";
      list.append(empty);
    }
  }
  function appendRoomFetch(list, result, all) {
    const fetchBar = document.createElement("div");
    fetchBar.className = "group-fetch";
    const fetchButton = document.createElement("button");
    fetchButton.textContent = result.fetch?.running ? "Cancel fetch" : "Fetch all rooms";
    fetchButton.onclick = async () => {
      if (result.fetch?.running) return perform("fetch-cancel", {});
      if (!await confirmRoomFetch(all.size)) return;
      await perform("fetch", {
        hubs: [...all.values()].map(({ address, name }) => ({ address, name }))
      });
    };
    fetchBar.append(fetchButton);
    if (result.fetch) {
      const progress2 = document.createElement("small");
      progress2.setAttribute("role", "status");
      const job = result.fetch;
      progress2.textContent = `${job.completed}/${job.total} \xB7 ${job.succeeded} fetched \xB7 ${job.failed} unavailable${job.current ? ` \xB7 ${job.current}` : ""}`;
      fetchBar.append(progress2);
    }
    list.append(fetchBar);
  }
  function appendHubList(list, all, saved, query) {
    for (const hub of [...all.values()].sort(
      (a, b) => Number(saved.has(b.address)) - Number(saved.has(a.address)) || a.name.localeCompare(b.name)
    )) {
      if (!hubMatches(hub, query)) continue;
      const button = document.createElement("button");
      button.className = "browser-site entry-group";
      button.classList.toggle("entry-selected", hub.address === selectedHub);
      button.innerHTML = `<strong>${escapeHTML(hub.name)}</strong><small>${escapeHTML(hub.phase.replaceAll("_", " "))}</small>`;
      button.onclick = () => {
        showGroupContent();
        selectedHub = hub.address;
        selectedRoom = null;
        signature = "";
        renderGroups().catch((e) => showToast(e.message));
      };
      list.append(button);
    }
  }
  function renderGroupPanel(owner, result, all, saved, query) {
    const pane = $("groups-detail");
    ensureGroupPanel(pane);
    const roomKey = selectedHub && selectedRoom ? JSON.stringify([owner, selectedHub, selectedRoom]) : null;
    roomDrafts.select(roomKey, $("group-text"));
    const hub = all.get(selectedHub);
    $("group-forget").hidden = !saved.has(selectedHub);
    $("group-forget").disabled = busy;
    $("group-part").hidden = !selectedRoom;
    if (selectedHub && document.activeElement !== $("group-hub"))
      $("group-hub").value = selectedHub;
    $("group-status").textContent = hub ? `${hub.name} \xB7 ${hub.phase.replaceAll("_", " ")}${hub.roomListChecked ? ` \xB7 Rooms checked ${new Date(hub.roomListChecked * 1e3).toLocaleString()}` : ""}${hub.error ? " \xB7 " + hub.error : ""}` : "Choose or connect to a hub";
    $("group-directory").hidden = !directoryVisible;
    $("group-join").hidden = !directoryVisible;
    $("group-rooms").replaceChildren();
    $("group-refresh").disabled = hub?.phase !== "connected" || busy || hub?.roomListPending;
    const rooms = directoryVisible ? publicRooms(hub?.availableRooms) : [];
    const matchingRooms = rooms.filter(
      (room) => !query || `${hub?.name} ${hub?.address}`.toLowerCase().includes(query) || roomMatches(room, query)
    );
    $("group-title").textContent = selectedRoom ? `#${selectedRoom.replace(/^#\s*/, "")}` : hub?.name || "Groups";
    renderHubDetails(hub, result);
    $("group-messages").hidden = !selectedRoom;
    $("group-send").hidden = !selectedRoom;
    renderRoomDirectory(hub, rooms, matchingRooms, query);
    $("group-send").querySelector("button").disabled = !hub?.joined?.includes(selectedRoom) || busy;
    $("group-text").placeholder = selectedRoom ? `Message ${selectedRoom}` : "Join a room to send";
    const log = $("group-messages");
    let previousDay = null;
    const history2 = latestNotices(result.messages).filter((message) => !directoryNotice(message, rooms)).map((message) => {
      const day = dayKey(message.received);
      const separator = day !== previousDay ? dateSeparator(message.received).outerHTML : "";
      previousDay = day;
      return separator + groupMessage(message);
    }).join("");
    renderGroupHistory(log, roomKey, history2);
  }
  function renderHubDetails(hub, result) {
    const members = hub?.members?.[selectedRoom];
    $("group-members").hidden = !Array.isArray(members);
    $("group-member-count").textContent = `Reported members (${members?.length || 0})`;
    const names = new Map(
      (result.messages || []).map((message) => [message.sender, message.nick])
    );
    $("group-member-list").innerHTML = (members || []).map(
      (address) => `<li title="${escapeHTML(address)}">${escapeHTML(names.get(address) || address)}</li>`
    ).join("");
    const labels = {
      max_nick_bytes: "Nickname bytes",
      max_rooms_per_session: "Rooms",
      max_room_name_bytes: "Room name bytes",
      max_msg_body_bytes: "Message bytes",
      rate_limit_msgs_per_minute: "Messages/minute"
    };
    $("group-hub-details").textContent = [
      ...Object.entries(hub?.limits || {}).map(
        ([key2, value]) => `${labels[key2] || key2}: ${value}`
      ),
      ...hub?.capabilities?.length ? [`Capabilities: ${hub.capabilities.join(", ")}`] : []
    ].join(" \xB7 ");
  }
  function renderRoomDirectory(hub, rooms, matchingRooms, query) {
    if (!matchingRooms.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = query && rooms.length ? "No rooms match your search." : hub?.phase !== "connected" ? "Connect to see this hub\u2019s public rooms." : hub?.roomListLoaded ? "No public rooms listed." : hub?.roomListPending ? "Requesting rooms\u2026" : "No room list received. You can join a room by name.";
      $("group-rooms").append(empty);
    }
    for (const room of matchingRooms) {
      const row = document.createElement("div");
      row.className = "group-directory-row";
      const info = document.createElement("span");
      info.innerHTML = `<strong>${escapeHTML(room.name)}</strong>${room.topic ? `<small>${escapeHTML(room.topic)}</small>` : ""}`;
      const button = document.createElement("button");
      button.type = "button";
      const joined = hub.rooms.includes(room.name);
      button.textContent = joined ? "Open" : room.keyed ? "Key required" : "Join";
      button.disabled = !joined && room.keyed || busy;
      button.onclick = () => {
        selectedRoom = room.name;
        if (joined) {
          directoryVisible = false;
          signature = "";
          renderGroups().catch((e) => showToast(e.message));
        } else {
          (async () => {
            if (hub?.phase !== "connected") {
              if (!await perform("connect", { hub: selectedHub, name: hub.name }))
                return;
              showToast("Connecting to hub. Join the room once connected.");
              return;
            }
            directoryVisible = false;
            await perform("action", {
              hub: selectedHub,
              action: "join",
              room: room.name
            });
          })();
        }
      };
      row.append(info, button);
      $("group-rooms").append(row);
    }
  }
  function ensureGroupPanel(pane) {
    if (pane.querySelector("#group-connect")) return;
    pane.innerHTML = `
    <div class="groups-panel">
      <div class="group-heading">
        <button type="button" id="group-show-rooms" aria-label="Show rooms" title="Show rooms">\u2630</button>
        <h2 id="group-title">Groups</h2>
      </div>
      <details id="group-manage">
        <summary>Hub settings</summary>
        <form id="group-connect" class="group-controls">
          <input id="group-hub" aria-label="RRC hub address"
                 placeholder="RRC hub address" required pattern="[0-9a-f]{32}">
          <button>Connect</button>
          <button type="button" id="group-disconnect">Disconnect</button>
          <button type="button" id="group-forget"
                  title="Stop reconnecting and remove from saved hubs. Keep cached rooms and history.">
            Remove from saved hubs
          </button>
        </form>
        <button type="button" id="group-part">Leave room</button>
        <p id="group-hub-details" class="muted"></p>
      </details>
      <p id="group-status" role="status"></p>
      <form id="group-join" class="group-controls">
        <input id="group-room" aria-label="Room name" placeholder="Room name" required>
        <button>Join room</button>
      </form>
      <section id="group-directory">
        <h3>Public rooms</h3>
        <button type="button" id="group-refresh">Refresh rooms</button>
        <div id="group-rooms"></div>
      </section>
      <details id="group-members" hidden><summary id="group-member-count">Reported members</summary><ul id="group-member-list"></ul></details>
      <div id="group-messages" role="log" aria-label="Room messages"></div>
      <form id="group-send" class="group-controls">
        <input id="group-text" aria-label="Group message" placeholder="Message" title="Use /me for an action or /notice for a notice" required>
        <button>Send</button>
      </form>
    </div>`;
    bindGroupActions();
  }
  function bindGroupActions() {
    $("group-show-rooms").onclick = () => {
      const body = document.querySelector(".app-body");
      body.classList.remove("mobile-content", "sidebar-collapsed");
    };
    $("group-connect").onsubmit = (e) => {
      e.preventDefault();
      if (busy) return;
      const address = $("group-hub").value.trim();
      if (address !== selectedHub) selectedRoom = null;
      selectedHub = address;
      perform("connect", {
        hub: selectedHub,
        name: model.network.announces.find((a) => a.address === selectedHub)?.display_name
      });
    };
    $("group-refresh").onclick = () => perform("action", { hub: selectedHub, action: "list" });
    $("group-forget").onclick = async () => {
      if (await perform("action", { hub: selectedHub, action: "forget" })) {
        selectedRoom = null;
        signature = "";
        await renderGroups();
        showToast("Hub removed from saved hubs. History kept.");
      }
    };
    $("group-disconnect").onclick = () => perform("action", { hub: selectedHub, action: "disconnect" });
    $("group-join").onsubmit = (e) => {
      e.preventDefault();
      selectedRoom = $("group-room").value.trim().toLowerCase();
      directoryVisible = false;
      perform("action", {
        hub: selectedHub,
        room: selectedRoom,
        action: "join"
      });
    };
    $("group-part").onclick = () => perform("action", {
      hub: selectedHub,
      room: selectedRoom,
      action: "part"
    });
    $("group-send").onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const input = $("group-text"), text = input.value;
      const owner = model.active.id;
      const hub = selectedHub;
      const room = selectedRoom;
      const key2 = JSON.stringify([owner, hub, room]);
      const sent = await perform("action", {
        hub: selectedHub,
        room: selectedRoom,
        action: "send",
        text
      });
      if (sent && model.active?.id === owner) roomDrafts.sent(key2, text);
    };
  }
  function confirmRoomFetch(count) {
    return new Promise((resolve) => {
      const dialog2 = document.createElement("dialog");
      dialog2.innerHTML = `<form method="dialog"><h2>Fetch public rooms</h2><p>This contacts ${count} known hubs one at a time using your identity. It can take several minutes, especially over radio.</p><p>You can cancel at any time. Completed results stay saved on this device. No rooms will be joined.</p><div class="dialog-actions"><button value="cancel">Cancel</button><button value="fetch">Fetch rooms</button></div></form>`;
      dialog2.addEventListener(
        "close",
        () => {
          const accepted = dialog2.returnValue === "fetch";
          dialog2.remove();
          resolve(accepted);
        },
        { once: true }
      );
      document.body.append(dialog2);
      dialog2.showModal();
    });
  }
  function showGroupContent() {
    document.querySelector(".app-body").classList.add("mobile-content");
  }

  // ui/app.js
  init_core();

  // ui/user-activity.js
  function initUserActivity(document2, report, now = () => Date.now()) {
    let lastSent = -Infinity;
    const touch = (force = false) => {
      if (document2.hidden || !force && now() - lastSent < 3e4) return;
      lastSent = now();
      Promise.resolve(report()).catch(() => {
        lastSent = -Infinity;
      });
    };
    for (const event of ["pointerdown", "keydown", "wheel", "touchstart"])
      document2.addEventListener(event, () => touch(), { passive: true });
    document2.addEventListener("visibilitychange", () => touch(true));
    touch(true);
  }

  // ui/icons.js
  init_core();
  var iconCatalog = {};
  var avatarPalette = {
    green: ["70e7a3", "2e503c"],
    teal: ["9de9de", "204d49"],
    blue: ["b4d5ff", "254566"],
    amber: ["ffdc9b", "574326"],
    purple: ["e1bdff", "49335f"],
    rose: ["ffbfd9", "60364b"]
  };
  function iconMarkup(profile) {
    const colors = avatarPalette[profile.color] || avatarPalette.green;
    const fg = /^[0-9a-f]{6}$/i.test(profile.foreground || "") ? profile.foreground : colors[0];
    const bg = /^[0-9a-f]{6}$/i.test(profile.background || "") ? profile.background : colors[1];
    const glyph = iconCatalog[profile.icon] || iconCatalog.account || "\u2022";
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#${bg}"/><text class="mdi-glyph" x="32" y="34" text-anchor="middle" dominant-baseline="central" fill="#${fg}">${escapeHTML(glyph)}</text></svg>`;
  }
  function applyAvatar(element, profile) {
    element.innerHTML = iconMarkup(profile);
  }
  function renderIconChoices(onSelect) {
    const query = $("manage-icon-search").value.trim().toLowerCase();
    const favorites = [
      "account",
      "account-circle",
      "pine-tree",
      "satellite-variant",
      "radio-handheld",
      "antenna",
      "compass",
      "shield-outline",
      "medical-bag",
      "ambulance",
      "fire-truck",
      "home",
      "tent",
      "hiking",
      "binoculars",
      "fox",
      "cat",
      "dog",
      "owl",
      "earth",
      "mountain",
      "lighthouse",
      "sail-boat",
      "car",
      "bike",
      "star",
      "lightning-bolt",
      "wrench",
      "hammer-wrench",
      "tools",
      "access-point",
      "wifi",
      "lan",
      "server",
      "book-open-page-variant",
      "flower",
      "leaf",
      "paw",
      "rocket-launch",
      "robot"
    ];
    const names = query ? Object.keys(iconCatalog).filter((name) => name.includes(query)).slice(0, 100) : favorites.filter((name) => iconCatalog[name]);
    $("icon-grid").replaceChildren();
    names.forEach((name) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "icon-choice";
      button.title = name;
      button.setAttribute("aria-label", name);
      button.setAttribute(
        "aria-pressed",
        String($("manage-icon").value === name)
      );
      button.innerHTML = `<span class="mdi-glyph">${escapeHTML(iconCatalog[name])}</span>`;
      button.onclick = () => {
        $("manage-icon").value = name;
        onSelect();
        renderIconChoices(onSelect);
      };
      $("icon-grid").append(button);
    });
    $("icon-count").textContent = query ? `${names.length} shown \xB7 ${Object.keys(iconCatalog).length.toLocaleString()} bundled icons` : `Suggested icons \xB7 ${Object.keys(iconCatalog).length.toLocaleString()} available by search`;
  }
  async function loadIcons() {
    const response = await fetch("vendor/mdi/icons.json");
    if (!response.ok)
      throw new Error("The bundled icon catalog could not be loaded.");
    iconCatalog = await response.json();
  }
  function serviceIcon(name) {
    return `<span class="mdi-glyph" aria-hidden="true">${escapeHTML(iconCatalog[name] || iconCatalog.web || "\u2022")}</span>`;
  }

  // ui/pairing-ui.js
  var import_qrcode = __toESM(require_qrcode(), 1);
  var import_jsqr = __toESM(require_jsqr(), 1);
  init_core();
  var timer;
  var stream;
  var scanFrame;
  var scanVersion = 0;
  var remoteAtOpen = false;
  function stopScan() {
    scanVersion++;
    cancelAnimationFrame(scanFrame);
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    $("pairing-camera").srcObject = null;
    $("pairing-camera").hidden = true;
  }
  function reviewCode() {
    try {
      const invite = JSON.parse($("pairing-code").value);
      if (invite.cixnet !== 1 || !invite.name || !invite.public)
        throw new Error();
      $("pairing-review").textContent = `Connect to ${invite.name} at ${invite.host}:${invite.port}. Desktop fingerprint: ${invite.destination}. Approving shares the selected identities' saved conversations, files, browser and settings. Private identity keys stay on this phone. Only approve a code shown by your own computer.`;
      $("pairing-approve").disabled = false;
    } catch {
      $("pairing-review").textContent = "Scan the desktop's ciXnet code, or paste its pairing code below.";
      $("pairing-approve").disabled = true;
    }
  }
  async function refresh() {
    const state = await api("pairing/status");
    const banner = $("paired-banner");
    banner.hidden = !state.remote;
    document.body.classList.toggle("using-phone", Boolean(state.remote));
    $("paired-label").textContent = state.remote ? `Using phone \xB7 ${state.remote.name}${state.connected ? "" : " \xB7 disconnected"}` : "";
    if (!$("pairing-dialog").open) return;
    $("pairing-status").textContent = state.error || (state.busy ? "Connecting\u2026" : state.connected ? "Phone connected. Open phone client to continue." : state.serving ? "Desktop connected. Revoke its access below when needed." : "Your receiver keeps running independently.");
    const host = $("pairing-host");
    if (!host.options.length)
      for (const address of state.addresses)
        host.add(new Option(address, address));
    $("paired-devices").replaceChildren();
    if (!state.devices.length) {
      const empty = document.createElement("p");
      empty.className = "pairing-help";
      empty.textContent = "No paired devices yet.";
      $("paired-devices").append(empty);
    }
    for (const device of state.devices) {
      const row = document.createElement("div");
      row.className = "paired-device";
      const name = document.createElement("span");
      name.textContent = device.name;
      const revoke = document.createElement("button");
      revoke.type = "button";
      revoke.textContent = "Revoke";
      revoke.onclick = async () => {
        try {
          await api("pairing/revoke", { id: device.id });
          await refresh();
        } catch (error) {
          showToast(error.message);
        }
      };
      row.append(name, revoke);
      $("paired-devices").append(row);
    }
    $("pairing-use-phone").hidden = !state.connected;
    if (state.connected && !remoteAtOpen)
      $("pairing-status").textContent = "Phone approved and connected. Open phone client to see its identities and saved messages.";
  }
  function selectMode(phone) {
    stopScan();
    $("pairing-computer").hidden = phone;
    $("pairing-phone").hidden = !phone;
    $("pairing-computer-tab").setAttribute("aria-selected", String(!phone));
    $("pairing-phone-tab").setAttribute("aria-selected", String(phone));
  }
  async function open() {
    remoteAtOpen = !$("paired-banner").hidden;
    $("pairing-owners").replaceChildren();
    if (!remoteAtOpen)
      for (const profile of model.profiles) {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.value = profile.id;
        input.checked = !profile.locked;
        input.disabled = Boolean(profile.locked);
        label.append(
          input,
          document.createTextNode(
            ` ${profile.display_name || profile.nickname}${profile.locked ? " (unlock on phone first)" : ""}`
          )
        );
        $("pairing-owners").append(label);
      }
    selectMode(/Android/i.test(navigator.userAgent));
    showDialog("pairing-dialog");
    syncPairingTimer();
  }
  function syncPairingTimer() {
    clearInterval(timer);
    if (document.hidden || !$("pairing-dialog").open) return;
    const update = () => refresh().catch((error) => {
      $("pairing-status").textContent = error.message;
    });
    update();
    timer = setInterval(update, 2e3);
  }
  function initPairing() {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopScan();
      syncPairingTimer();
    });
    $("pairing-computer-tab").onclick = () => selectMode(false);
    $("pairing-phone-tab").onclick = () => selectMode(true);
    for (const id of ["pairing-computer-tab", "pairing-phone-tab"]) {
      $(id).onkeydown = (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
          return;
        event.preventDefault();
        const phone = event.key === "End" || event.key !== "Home" && $("pairing-phone").hidden;
        selectMode(phone);
        $(phone ? "pairing-phone-tab" : "pairing-computer-tab").focus();
      };
    }
    for (const id of ["pairing-open", "settings-pairing"])
      $(id).onclick = () => open().catch((error) => showToast(error.message));
    $("pairing-dialog").addEventListener("close", () => {
      clearInterval(timer);
      stopScan();
    });
    $("pairing-code").oninput = reviewCode;
    $("pairing-create").onclick = async () => {
      try {
        const result = await api("pairing/invite", {
          host: $("pairing-host").value,
          name: $("pairing-name").value,
          allowFirewall: $("pairing-firewall").checked
        });
        const qr = (0, import_qrcode.default)(0, "M");
        qr.addData(result.code);
        qr.make();
        $("pairing-qr").src = qr.createDataURL(4, 12);
        $("pairing-qr").hidden = false;
        $("pairing-export").value = result.code;
        $("pairing-instructions").textContent = `Scan with ciXnet on the phone within 5 minutes. Keep this window open. If Windows asks, allow TCP port ${result.port} on your private LAN only. No VPN is needed. ${result.firewall || ""}`;
      } catch (error) {
        $("pairing-status").textContent = error.message;
      }
    };
    $("pairing-scan").onclick = scanCode;
    $("pairing-approve").onclick = async () => {
      const owners = [
        ...$("pairing-owners").querySelectorAll("input:checked")
      ].map((input) => input.value);
      try {
        await api("pairing/connect", {
          code: $("pairing-code").value,
          owners,
          name: "ciXnet phone"
        });
        $("pairing-status").textContent = "Connecting to approved desktop\u2026";
      } catch (error) {
        $("pairing-status").textContent = error.message;
      }
    };
    $("pairing-use-phone").onclick = () => location.reload();
    $("paired-disconnect").onclick = async () => {
      try {
        await api("pairing/disconnect", {});
        location.reload();
      } catch (error) {
        showToast(error.message);
      }
    };
    refresh().catch(() => {
    });
  }
  async function scanCode() {
    stopScan();
    const version = scanVersion;
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      if (version !== scanVersion || document.hidden || !$("pairing-dialog").open) {
        camera.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = camera;
      const video = $("pairing-camera");
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      if (version !== scanVersion) return;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      let last = 0;
      const scan = (now) => {
        if (version !== scanVersion || !stream || !$("pairing-dialog").open)
          return;
        if (video.videoWidth && now - last > 200) {
          last = now;
          canvas.width = Math.min(800, video.videoWidth);
          canvas.height = Math.round(
            video.videoHeight * canvas.width / video.videoWidth
          );
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = context.getImageData(0, 0, canvas.width, canvas.height);
          const code = (0, import_jsqr.default)(image.data, image.width, image.height);
          if (code) {
            $("pairing-code").value = code.data;
            stopScan();
            reviewCode();
            return;
          }
        }
        scanFrame = requestAnimationFrame(scan);
      };
      scanFrame = requestAnimationFrame(scan);
    } catch {
      if (version !== scanVersion) return;
      stopScan();
      $("pairing-status").textContent = "Camera unavailable. You can paste the desktop pairing code instead.";
    }
  }

  // ui/about-ui.js
  init_core();
  function initAbout() {
    const content = $("about-content");
    let page = null;
    const back = $("about-back");
    function showCredits() {
      content.replaceChildren(page);
      back.hidden = true;
    }
    for (const link of document.querySelectorAll('a[href="about.html"]')) {
      link.onclick = async (event) => {
        event.preventDefault();
        showDialog("about-dialog");
        try {
          if (!page) {
            const response = await fetch("about.html");
            if (!response.ok)
              throw new Error("Could not load local project information");
            const document2 = new DOMParser().parseFromString(
              await response.text(),
              "text/html"
            );
            page = document2.querySelector("main");
            if (!page) throw new Error("Project information is unavailable");
            page.querySelector(".about-header")?.remove();
          }
          showCredits();
        } catch (error) {
          content.textContent = error.message;
        }
      };
    }
    back.onclick = showCredits;
    content.onclick = async (event) => {
      const link = event.target.closest('a[href^="licenses/"]');
      if (!link) return;
      event.preventDefault();
      try {
        const response = await fetch(link.getAttribute("href"));
        if (!response.ok) throw new Error("Could not load the local license");
        const text = document.createElement("pre");
        text.className = "license-text";
        text.textContent = await response.text();
        content.replaceChildren(text);
        back.hidden = false;
      } catch (error) {
        content.textContent = error.message;
        back.hidden = false;
      }
    };
  }

  // ui/protection-ui.js
  init_core();
  var busy2 = false;
  async function verify(profile, action) {
    if (busy2) throw new Error("Finish the current Windows Hello prompt first");
    busy2 = true;
    try {
      const { job } = await api(`identity/protection/${action}`, {
        owner: profile.id
      });
      showToast("Complete the Windows Hello prompt on your device");
      while (true) {
        const result = await api("identity/protection/result", {
          owner: profile.id,
          job
        });
        if (result.state === "failed") throw new Error(result.error);
        if (result.state === "complete") return result;
        await new Promise((resolve) => setTimeout(resolve, 700));
      }
    } finally {
      busy2 = false;
    }
  }
  async function ensureIdentityUnlocked(profile) {
    const status = await api("identity/protection/status", { owner: profile.id });
    if (status.locked && model.pairedPhone)
      throw new Error("Unlock this identity on your phone, then try again.");
    if (status.locked) await verify(profile, "unlock");
  }
  var refreshId = 0;
  async function refreshProtection() {
    const id = ++refreshId;
    const owner = model.active?.id;
    const enable = $("protection-enable");
    const disable = $("protection-disable");
    const note = $("protection-note");
    const label = $("protection-status");
    enable.hidden = disable.hidden = note.hidden = true;
    label.textContent = "";
    if (!owner) return;
    if (model.pairedPhone) {
      label.textContent = "Manage this identity on your phone.";
      return;
    }
    const status = await api("identity/protection/status", { owner });
    if (id !== refreshId || model.active?.id !== owner || model.pairedPhone)
      return;
    if (!status.available) {
      label.textContent = status.protected ? "Check Windows Hello in your device settings." : "Use your device\u2019s screen lock to keep your messages private.";
      return;
    }
    enable.hidden = status.protected;
    disable.hidden = !status.protected;
    note.hidden = false;
    label.textContent = status.protected ? "Windows Hello is on for this identity." : "Use your fingerprint, face or PIN to open this identity.";
  }
  function initProtection() {
    for (const action of ["enable", "disable"]) {
      $(`protection-${action}`).onclick = async () => {
        try {
          await verify(model.active, action);
          await refreshProtection();
          showToast(
            action === "enable" ? "Identity protection enabled" : "Identity protection disabled"
          );
        } catch (error) {
          $("protection-status").textContent = error.message;
        }
      };
    }
  }

  // ui/identity-ui.js
  init_core();
  var onSelectIdentity;
  var editingIdentity;
  function syncIdentityUI() {
    if (!model.active) return;
    $("nickname").textContent = model.active.nickname;
    applyAvatar($("avatar"), model.active);
    $("avatar").dataset.tone = model.active.color || "green";
    $("identity-summary-label").textContent = model.active.display_name || model.active.nickname;
    document.title = model.active.nickname + " \xB7 ciXnet";
  }
  function renderProfiles() {
    $("profiles").replaceChildren();
    model.profiles.forEach((profile) => {
      const row = document.createElement("div");
      row.className = "identity-row";
      const select = document.createElement("button");
      select.className = "profile";
      select.innerHTML = `<span class="avatar">${iconMarkup(profile)}</span><span class="profile-label"><strong>${escapeHTML(profile.nickname)}</strong><small>${escapeHTML(profile.id)}</small><small>${profile.locked ? "Locked \xB7 Windows Hello" : `${profile.message_count || 0} saved messages`}</small></span><span>\u2192</span>`;
      select.onclick = () => onSelectIdentity(profile);
      const edit = document.createElement("button");
      edit.className = "profile-edit";
      edit.textContent = "\u270E";
      edit.title = "Manage " + profile.nickname;
      edit.setAttribute("aria-label", "Manage identity " + profile.nickname);
      edit.onclick = () => openIdentityManager(profile);
      row.append(select, edit);
      $("profiles").append(row);
    });
  }
  async function openIdentityManager(profile) {
    try {
      await ensureIdentityUnlocked(profile);
    } catch (error) {
      showToast(error.message);
      return;
    }
    editingIdentity = profile;
    $("manage-nickname").value = profile.nickname;
    $("manage-display").value = profile.display_name || profile.nickname;
    $("manage-icon").value = profile.icon || "account";
    $("manage-icon-search").value = "";
    $("manage-color").value = profile.color || "green";
    $("manage-address").textContent = profile.id;
    $("manage-error").textContent = "";
    previewIdentity();
    renderIconChoices(previewIdentity);
    showDialog("manage-dialog");
  }
  function previewIdentity() {
    applyAvatar($("manage-preview-avatar"), {
      icon: $("manage-icon").value,
      color: $("manage-color").value
    });
    $("manage-preview-name").textContent = $("manage-display").value || "Display name";
  }
  function initIdentities({ onSelect }) {
    onSelectIdentity = onSelect;
    bindProfileEditor();
    bindProfileBackup();
    bindHistoryTransfer();
    $("create-open").onclick = () => openIdentityForm(false);
    $("import-open").onclick = () => openIdentityForm(true);
    $("identity-form").onsubmit = submitIdentity;
  }
  function bindProfileEditor() {
    $("identity-manage").onclick = () => openIdentityManager(model.active);
    ["manage-nickname", "manage-display", "manage-color"].forEach(
      (id) => $(id).addEventListener("input", previewIdentity)
    );
    $("manage-form").onsubmit = async (e) => {
      e.preventDefault();
      const profile = editingIdentity;
      $("manage-save").disabled = true;
      $("manage-error").textContent = "";
      try {
        const result = await api("identity/update", {
          id: profile.id,
          nickname: $("manage-nickname").value,
          display_name: $("manage-display").value,
          symbol: "",
          icon: $("manage-icon").value,
          color: $("manage-color").value
        });
        Object.assign(profile, result);
        renderProfiles();
        syncIdentityUI();
        if (profile !== editingIdentity) return;
        $("manage-dialog").close();
        showToast("Identity updated");
      } catch (error) {
        if (profile === editingIdentity)
          $("manage-error").textContent = error.message;
      } finally {
        $("manage-save").disabled = false;
      }
    };
    $("manage-icon-search").addEventListener(
      "input",
      () => renderIconChoices(previewIdentity)
    );
    $("manage-import").onclick = () => {
      $("manage-dialog").close();
      openIdentityForm(true);
    };
    bindExport(
      "manage-export",
      "identity/export",
      ".identity",
      "Private identity file exported"
    );
  }
  function bindExport(buttonId, path, suffix, success) {
    const button = $(buttonId);
    button.onclick = async () => {
      const profile = editingIdentity;
      const owner = profile.id;
      button.disabled = true;
      $("manage-error").textContent = "";
      try {
        const response = await apiResponse(
          path,
          path === "identity/export" ? { id: owner } : { owner }
        );
        if (!response.ok)
          throw Error((await response.json()).error || "Export failed");
        await saveBlob(await response.blob(), `cixnet-${owner}${suffix}`);
        showToast(success);
      } catch (error) {
        if (editingIdentity === profile)
          $("manage-error").textContent = error.message;
        else showToast(error.message);
      } finally {
        button.disabled = false;
      }
    };
  }
  function bindProfileBackup() {
    bindExport(
      "backup-export",
      "backup/export",
      "-backup.json",
      "Profile backup saved"
    );
    const openRestore = () => {
      $("manage-dialog").close();
      $("backup-form").reset();
      $("backup-error").textContent = "";
      showDialog("backup-dialog");
    };
    $("backup-restore-open").onclick = openRestore;
    $("backup-restore-manage").onclick = openRestore;
    $("backup-form").onsubmit = async (event) => {
      event.preventDefault();
      $("backup-submit").disabled = true;
      try {
        const file = $("backup-file").files[0];
        if (!file || file.size > 16 * 1024 * 1024)
          throw Error("Choose a backup smaller than 16 MB");
        const result = await api("backup/import", {
          archive: await file.text(),
          restore_settings: $("backup-settings").checked
        });
        const state = await api("state");
        model.profiles = state.profiles;
        model.settings = state.settings;
        renderProfiles();
        $("backup-dialog").close();
        showToast(
          result.restart_required ? "Profile restored. Restart ciXnet to apply connection settings." : "Profile restored"
        );
        await onSelectIdentity(result.profile);
      } catch (error) {
        $("backup-error").textContent = error.message;
      } finally {
        $("backup-submit").disabled = false;
      }
    };
  }
  function bindHistoryTransfer() {
    bindExport(
      "history-export",
      "history/export",
      "-history.json",
      "Conversations exported"
    );
    $("history-import").onclick = () => $("history-file").click();
    $("history-file").onchange = async () => {
      const input = $("history-file");
      const file = input.files[0];
      if (!file) return;
      $("history-import").disabled = true;
      try {
        if (file.size > 16 * 1024 * 1024)
          throw Error("Choose an archive smaller than 16 MB");
        const result = await api("history/import", {
          owner: editingIdentity.id,
          archive: await file.text()
        });
        showToast(
          `${result.imported} messages imported, ${result.skipped} already present`
        );
        $("manage-error").textContent = "";
      } catch (error) {
        $("manage-error").textContent = error.message;
      } finally {
        input.value = "";
        $("history-import").disabled = false;
      }
    };
  }
  var importMode = false;
  function openIdentityForm(importing) {
    importMode = importing;
    $("identity-form").reset();
    $("identity-error").textContent = "";
    const title = importing ? "Import identity" : "Create identity";
    $("identity-title").textContent = title;
    $("identity-submit").textContent = title;
    $("identity-description").textContent = importing ? "Import an existing raw Reticulum private identity file." : "Create a Reticulum identity on this device.";
    $("import-field").classList.toggle("hidden", !importing);
    $("identity-file").required = importing;
    showDialog("identity-dialog");
  }
  async function submitIdentity(event) {
    event.preventDefault();
    const importing = importMode;
    $("identity-error").textContent = "";
    $("identity-submit").disabled = true;
    try {
      const body = { nickname: $("identity-name").value };
      if (importing) {
        const file = $("identity-file").files[0];
        if (!file || file.size !== 64)
          throw new Error(
            "Choose a raw 64-byte Reticulum private identity file."
          );
        body.file = btoa(
          String.fromCharCode(...new Uint8Array(await file.arrayBuffer()))
        );
      }
      const profile = await api(
        `identity/${importing ? "import" : "create"}`,
        body
      );
      model.profiles.push(profile);
      renderProfiles();
      $("identity-dialog").close();
      await onSelectIdentity(profile);
    } catch (error) {
      $("identity-error").textContent = error.message;
    } finally {
      $("identity-submit").disabled = false;
    }
  }

  // ui/micron-anchors.js
  function jumpMicronAnchor(root, anchor, origin = null) {
    try {
      anchor = decodeURIComponent(anchor);
    } catch {
    }
    let target = [...root.querySelectorAll("[data-micron-anchor]")].find(
      (item) => item.dataset.micronAnchor === anchor
    );
    if (!anchor)
      target = [...root.querySelectorAll("h1,h2,h3,h4,h5,h6,summary")].find(
        (heading) => origin ? !!(origin.compareDocumentPosition(heading) & 4) : heading.getBoundingClientRect().top > root.getBoundingClientRect().top
      );
    if (target) {
      let fold = target.closest("details");
      while (fold) {
        fold.open = true;
        fold = fold.parentElement?.closest("details");
      }
      target.scrollIntoView({ block: "start" });
    }
  }

  // ui/micron-partials.js
  var assetQueue = Promise.resolve();
  function queueNativeAsset(operation) {
    const result = assetQueue.catch(() => {
    }).then(operation);
    assetQueue = result;
    return result;
  }
  var MicronPartials = class {
    constructor({ request, render, visible, fields, changed = () => {
    } }) {
      Object.assign(this, { request, render, visible, fields, changed });
      this.entries = [];
      this.closed = false;
      this.running = false;
      this.resume = () => this.sync();
      document.addEventListener("visibilitychange", this.resume);
      document.addEventListener("cixnet-tab-change", this.resume);
    }
    add(block, element, base, depth = 0) {
      this.entries = this.entries.filter((entry) => entry.element.isConnected);
      if (depth >= 4 || this.entries.length >= 32) {
        element.textContent = "Embedded page limit reached";
        return;
      }
      const id = block.fields.find((field) => field.startsWith("pid="))?.slice(4);
      this.entries.push({ block, element, base, depth, id, due: Date.now() });
      this.sync();
    }
    refresh(ids) {
      for (const entry of this.entries) {
        if (ids.includes(entry.id)) {
          entry.due = Date.now();
          entry.revision = (entry.revision || 0) + 1;
        }
      }
      this.sync();
    }
    sync() {
      clearTimeout(this.timer);
      if (this.closed || !this.visible()) {
        this.abort?.abort();
        return;
      }
      if (!this.running) this.pump();
    }
    async pump() {
      if (this.closed || this.running || !this.visible()) return;
      this.entries = this.entries.filter((entry2) => entry2.element.isConnected);
      const entry = this.entries.filter((item) => Number.isFinite(item.due)).sort((a, b) => a.due - b.due)[0];
      if (!entry) return;
      if (entry.due > Date.now()) {
        this.timer = setTimeout(() => this.pump(), entry.due - Date.now());
        return;
      }
      this.running = true;
      const revision = entry.revision;
      const abort = new AbortController();
      this.abort = abort;
      try {
        const result = await this.request(
          entry.block.target,
          entry.base,
          this.fields(entry.block.fields),
          abort.signal
        );
        if (abort.signal.aborted || this.closed || !entry.element.isConnected)
          return;
        this.render(entry.element, result.source, result.url, entry.depth + 1);
        this.changed();
        if (entry.revision === revision)
          entry.due = entry.block.interval ? Date.now() + entry.block.interval * 1e3 : Infinity;
      } catch (error) {
        if (!abort.signal.aborted && entry.element.isConnected) {
          entry.element.textContent = "Embedded page: " + error.message;
          if (entry.revision === revision)
            entry.due = entry.block.interval ? Date.now() + entry.block.interval * 1e3 : Infinity;
        }
      } finally {
        this.running = false;
        this.abort = null;
        this.sync();
      }
    }
    close() {
      this.closed = true;
      clearTimeout(this.timer);
      this.abort?.abort();
      this.entries = [];
      document.removeEventListener("visibilitychange", this.resume);
      document.removeEventListener("cixnet-tab-change", this.resume);
    }
  };
  async function requestPartial(api2, owner, identify, url, base, data, signal) {
    if (signal.aborted) throw new Error("Cancelled");
    const job = await api2("browser/open", { owner, identify, url, base, data });
    const cancel = () => api2("browser/cancel", { owner, id: job.id }).catch(() => {
    });
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const deadline = Date.now() + 13e4;
      while (!signal.aborted && Date.now() < deadline) {
        const result = await api2("browser/status", { owner, id: job.id });
        if (result.phase === "done") {
          if (result.frame || result.download || typeof result.source !== "string")
            throw new Error("Expected a Micron page");
          return result;
        }
        if (["error", "cancelled"].includes(result.phase))
          throw new Error(result.error || "Cancelled");
        await new Promise((resolve) => {
          const done = () => {
            clearTimeout(timer3);
            signal.removeEventListener("abort", done);
            resolve();
          };
          const timer3 = setTimeout(done, 700);
          signal.addEventListener("abort", done, { once: true });
          if (signal.aborted) done();
        });
      }
      throw new Error(signal.aborted ? "Cancelled" : "Embedded page timed out");
    } finally {
      signal.removeEventListener("abort", cancel);
      await cancel();
    }
  }

  // ui/announce-freshness.js
  function freshness(received, now = Date.now() / 1e3) {
    const age = Math.max(0, now - Number(received));
    if (!Number.isFinite(age)) return 4;
    return [15 * 60, 60 * 60, 6 * 60 * 60, 24 * 60 * 60].filter(
      (limit) => age >= limit
    ).length;
  }
  function applyFreshness(element, received) {
    element.dataset.freshness = String(freshness(received));
    if (received)
      element.title = `Last heard ${new Date(received * 1e3).toLocaleString()} \xB7 ${element.title}`;
  }

  // ui/lxmf-links.js
  function lxmfAddress(value) {
    if (typeof value !== "string" || value.length > 2048) return null;
    const link = value.trim();
    const match = link.match(/^lxmf(?:\.delivery)?@([0-9a-f]{32})$/i) || link.match(/^lxmf:(?:\/\/)?([0-9a-f]{32})\/?(?:[?#].*)?$/i);
    return match ? match[1].toLowerCase() : null;
  }

  // ui/nomadnet-links.js
  function nomadnetLink(value) {
    if (typeof value !== "string" || !/^nomadnet:\/\//i.test(value)) return null;
    if (value.length > 2048) throw new Error("NomadNet link is too long");
    const parsed = new URL(value);
    if (!/^[a-f0-9]{32}$/i.test(parsed.hostname) || parsed.username || parsed.password || parsed.port)
      throw new Error("Invalid NomadNet destination");
    const path = decodeURIComponent(
      parsed.pathname === "/" || !parsed.pathname ? "/page/index.mu" : parsed.pathname
    );
    if (/[\x00-\x20\\:?`]/.test(path) || !(/^\/page\/.+\.mu$/.test(path) || /^\/(file|media)\//.test(path)))
      throw new Error("Invalid NomadNet page path");
    const data = {};
    const entries = [...parsed.searchParams];
    if (entries.length > 8) throw new Error("Too many NomadNet link variables");
    for (const [name, text] of entries) {
      if (!/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(name) || text.length > 512 || /[\x00-\x1f\x7f]/.test(text) || Object.prototype.hasOwnProperty.call(data, "var_" + name))
        throw new Error("Invalid NomadNet link variable");
      data["var_" + name] = text;
    }
    return {
      url: parsed.hostname.toLowerCase() + ":" + path + parsed.hash,
      data: entries.length ? data : null
    };
  }

  // ui/browse-filters.js
  var browseKinds = [
    { kind: "lxmf", label: "Stations", icon: "account" },
    { kind: "node", label: "NomadNet", icon: "text-box-outline" },
    { kind: "nomadpl", label: "NomadPL", icon: "web" }
  ];
  var storageKey = "cixnet-browse-kinds";
  function bookmarkName(bookmark, announces) {
    if (bookmark.name && bookmark.name !== bookmark.url) return bookmark.name;
    const address = bookmark.url.match(
      /^(?:nomadpl:\/\/|nomadnet:\/\/)?([0-9a-f]{32})(?=[:/]|$)/i
    )?.[1];
    return announces.find((item) => item.address === address?.toLowerCase())?.display_name || bookmark.name || bookmark.url;
  }
  function loadBrowseKinds(storage) {
    try {
      const saved = JSON.parse(storage.getItem(storageKey));
      if (Array.isArray(saved))
        return new Set(
          saved.filter((kind) => browseKinds.some((item) => item.kind === kind))
        );
    } catch {
    }
    return new Set(browseKinds.map((item) => item.kind));
  }
  function saveBrowseKinds(storage, selected) {
    try {
      storage.setItem(storageKey, JSON.stringify([...selected]));
    } catch {
    }
  }
  var nodeNames = new Intl.Collator(void 0, {
    sensitivity: "base",
    numeric: true
  });
  var discoveryCache;
  function discoveredNodes(announces, selected) {
    const kinds = [...selected].sort().join(",");
    if (discoveryCache?.announces === announces && discoveryCache.kinds === kinds)
      return discoveryCache.nodes;
    const nodes = announces.filter((item) => selected.has(item.kind)).sort(
      (a, b) => nodeNames.compare(
        a.display_name || "Unnamed station",
        b.display_name || "Unnamed station"
      ) || nodeNames.compare(a.address, b.address)
    );
    discoveryCache = { announces, kinds, nodes };
    return nodes;
  }

  // ui/browser-ui.js
  init_activity();

  // ui/micron-images.js
  init_core();
  function imageMime(bytes) {
    const starts = (values) => values.every((value, index) => bytes[index] === value);
    if (starts([137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
    if (starts([255, 216, 255])) return "image/jpeg";
    const text = (start2, end) => String.fromCharCode(...bytes.slice(start2, end));
    if (["GIF87a", "GIF89a"].includes(text(0, 6))) return "image/gif";
    if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
    return null;
  }
  var AUTO_IMAGE_BYTES = 64 * 1024;
  function trimImageCaches(pages, limit = 16 * 1024 * 1024) {
    let retained = 0;
    for (const page of [...pages].reverse()) {
      if (!page.images) continue;
      for (const [target, blob] of page.images) {
        if (retained + blob.size > limit) page.images.delete(target);
        else retained += blob.size;
      }
    }
  }
  function loadMicronImage(page, target, image, trimCache = () => {
  }) {
    if (target.startsWith(":/")) target = target.slice(1);
    const owner = model.active.id;
    const active = () => image.isConnected && model.active?.id === owner;
    page.images || (page.images = /* @__PURE__ */ new Map());
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Load image";
    image.after(button);
    const load = async (automatic = false) => {
      if (!active()) return;
      button.disabled = true;
      button.textContent = "Loading image\u2026";
      let request;
      try {
        if (!/^(?:[0-9a-f]{32}:)?\/(?:file|media)\//i.test(target))
          throw new Error("Image must use a native /media/ or /file/ address");
        let blob = page.images.get(target);
        if (!blob) {
          if (page.images.size >= 8) throw new Error("Page image limit reached");
          const job = await api("browser/open", {
            owner,
            url: target,
            base: page.resolved || page.url,
            identify: page.identify,
            max_bytes: automatic ? AUTO_IMAGE_BYTES : null
          });
          request = { owner, id: job.id };
          for (; ; ) {
            if (!active()) return;
            const result = await api("browser/status", request);
            if (result.phase === "done") {
              if (!result.download)
                throw new Error("The image did not return a file");
              const response = await apiResponse("browser/download", request);
              if (!response.ok) throw new Error("Could not retrieve image");
              const bytes = new Uint8Array(await response.arrayBuffer());
              const mime = imageMime(bytes);
              if (!mime) throw new Error("Unsupported image format");
              const total = [...page.images.values()].reduce(
                (sum, item) => sum + item.size,
                0
              );
              if (total + bytes.length > 8 * 1024 * 1024 || page.images.size >= 8)
                throw new Error("Page image limit reached");
              blob = new Blob([bytes], { type: mime });
              page.images.set(target, blob);
              trimCache();
              break;
            }
            if (["error", "cancelled"].includes(result.phase))
              throw new Error(result.error || "Image request cancelled");
            await new Promise((resolve) => setTimeout(resolve, 700));
          }
        }
        if (!active()) return;
        const url = URL.createObjectURL(blob);
        image.onload = () => URL.revokeObjectURL(url);
        image.onerror = () => {
          URL.revokeObjectURL(url);
          button.hidden = false;
          button.textContent = "Image could not be decoded";
        };
        image.src = url;
        offerPhotoSave(
          image,
          async () => blob,
          target.split("/").pop() || "photo"
        );
        button.hidden = true;
      } catch (error) {
        if (active()) {
          button.textContent = automatic ? "Load image (larger or unavailable)" : error.message;
          button.disabled = false;
        }
      } finally {
        if (request) api("browser/cancel", request).catch(() => {
        });
      }
    };
    const enqueue = (automatic) => {
      button.disabled = true;
      queueNativeAsset(() => load(automatic));
    };
    button.onclick = () => enqueue(false);
    enqueue(!page.images.has(target));
  }

  // ui/browser-ui.js
  init_core();

  // ui/micron.js
  function micronColor(value) {
    if (/^g[0-9]{2}$/.test(value || "")) {
      const shade = Math.round(Number(value.slice(1)) * 255 / 100);
      return `rgb(${shade}, ${shade}, ${shade})`;
    }
    return /^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value || "") ? `#${value}` : null;
  }
  function fieldToken(description, value, style) {
    const spec = description.split("|");
    const flags = spec.length > 1 ? spec[0] : "";
    const name = spec.length > 1 ? spec[1] : spec[0];
    const dimensions = flags.match(/(\d+)(?:x(\d+))?/);
    return {
      type: "field",
      style: { ...style },
      kind: flags.includes("^") ? "radio" : flags.includes("?") ? "checkbox" : flags.includes("!") ? "password" : "text",
      name,
      value,
      choice: spec[2],
      checked: spec[3] === "*",
      width: Math.max(1, Math.min(256, Number(dimensions?.[1] || 24))),
      rows: Math.max(1, Math.min(256, Number(dimensions?.[2] || 1)))
    };
  }
  function inline(text, state) {
    const result = [];
    let buffer = "";
    const flush = () => {
      if (buffer)
        result.push({ type: "text", text: buffer, style: { ...state.style } });
      buffer = "";
    };
    for (let i = 0; i < text.length; ) {
      if (text[i] === "\\" && i + 1 < text.length) {
        buffer += text[i + 1];
        i += 2;
        continue;
      }
      const bareLink = text[i] === "[" && /^\[[^`\]\n]+`(?::?\/(?:page|file)\/)[^`\]\n]+\]/.test(text.slice(i));
      if (!bareLink && (text[i] !== "`" || i + 1 >= text.length)) {
        buffer += text[i++];
        continue;
      }
      flush();
      const command = bareLink ? "[" : text[i + 1];
      i += bareLink ? 1 : 2;
      const toggle = { "!": "bold", "*": "italic", _: "underline" }[command];
      if (toggle) state.style[toggle] = !state.style[toggle];
      else if (command === "`") {
        state.style = {};
        state.align = "left";
      } else if (["c", "l", "r", "a"].includes(command))
        state.align = { c: "center", l: "left", r: "right", a: "left" }[command];
      else if (command === "f" || command === "b")
        delete state.style[command === "f" ? "fg" : "bg"];
      else if (command === "F" || command === "B") {
        const truecolor = text[i] === "T";
        const count = truecolor ? 6 : 3;
        const value = text.slice(
          i + (truecolor ? 1 : 0),
          i + (truecolor ? 1 : 0) + count
        );
        const color = micronColor(value);
        if (color) {
          state.style[command === "F" ? "fg" : "bg"] = color;
          i += count + (truecolor ? 1 : 0);
        }
      } else if (command === ":") {
        const match = text.slice(i).match(/^[A-Za-z0-9_-]+/);
        if (match) {
          result.push({ type: "anchor", name: match[0] });
          i += match[0].length;
        }
      } else if (command === "[") {
        const end = text.indexOf("]", i);
        if (end < 0) {
          buffer += "`[";
          continue;
        }
        const parts = text.slice(i, end).split("`");
        const target = parts.length === 1 ? parts[0] : parts[1];
        result.push({
          type: "link",
          label: parts.length === 1 ? target : parts[0] || target,
          target,
          fields: (parts[2] || "").split("|").filter(Boolean),
          style: { ...state.style }
        });
        i = end + 1;
      } else if (command === "<") {
        const middle = text.indexOf("`", i);
        const end = middle < 0 ? -1 : text.indexOf(">", middle + 1);
        if (end < 0) {
          buffer += "`<";
          continue;
        }
        result.push(
          fieldToken(
            text.slice(i, middle),
            text.slice(middle + 1, end),
            state.style
          )
        );
        i = end + 1;
      } else buffer += "`" + command;
    }
    flush();
    if (result.length > 1e4)
      throw new Error("This Micron line has too many elements to render.");
    return result;
  }
  function tableCells(line) {
    const cells = [];
    let cell = "", construct = null;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\" && i + 1 < line.length) {
        cell += line[i] + line[++i];
        continue;
      }
      if (line[i] === "`" && ["[", "<"].includes(line[i + 1]))
        construct = line[i + 1] === "[" ? "]" : ">";
      if (construct && line[i] === construct) construct = null;
      if (line[i] === "|" && !construct) {
        cells.push(cell.trim());
        cell = "";
      } else cell += line[i];
    }
    cells.push(cell.trim());
    if (!cells[0]) cells.shift();
    if (!cells[cells.length - 1]) cells.pop();
    return cells;
  }
  function parseMicron(source) {
    if (typeof source !== "string" || source.length > 1024 * 1024)
      throw new Error("Micron page exceeds the 1 MiB rendering limit.");
    source = source.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
    const document2 = { blocks: [], fg: null, bg: null, foldGlyphs: null };
    const state = { style: {}, align: "left", depth: 0 };
    let literal = null, table = null;
    let remaining = 1e4;
    function countLine() {
      if (--remaining < 0)
        throw new Error("This page has too many lines to render.");
    }
    function append(block) {
      countLine();
      document2.blocks.push(block);
    }
    for (let line of source.split("\n")) {
      if (line === "`=") {
        if (literal) literal = null;
        else {
          literal = { type: "pre", text: "", depth: state.depth };
          append(literal);
        }
        continue;
      }
      if (literal) {
        literal.text += (line === "\\`=" ? "`=" : line) + "\n";
        continue;
      }
      if (line.startsWith("#")) {
        const color = line.match(
          /^#!(fg|bg)=([0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?|g[0-9]{2})$/
        );
        if (color) document2[color[1]] = micronColor(color[2]);
        const fold = line.match(/^#!fold\s+(\S+)(?:\s+(\S+))?/);
        if (fold) document2.foldGlyphs = [fold[1], fold[2] || fold[1]];
        continue;
      }
      if (/^`t(?:[lcr])?\d*$/.test(line)) {
        if (table) table = null;
        else {
          const options = line.match(/^`t([lcr])?(\d*)$/);
          table = {
            type: "table",
            rows: [],
            depth: state.depth,
            align: { l: "left", c: "center", r: "right" }[options[1]] || state.align,
            maxWidth: Math.max(1, Math.min(1e3, Number(options[2]) || 100))
          };
          append(table);
        }
        continue;
      }
      if (table) {
        const cells = tableCells(line);
        if (cells.length && cells.every((cell) => /^:?-{2,}:?$/.test(cell))) {
          table.header = true;
          table.columns = cells.map(
            (cell) => cell.endsWith(":") ? cell.startsWith(":") ? "center" : "right" : "left"
          );
          continue;
        }
        countLine();
        table.rows.push(cells.map((cell) => inline(cell, state)));
        continue;
      }
      parseContentLine(line, state, append);
    }
    return document2;
  }
  function parseContentLine(line, state, append) {
    let escaped = line.startsWith("\\"), folded = null;
    if (escaped) {
      line = line.slice(1);
      if (line.startsWith("`") || line.startsWith("\\")) line = "\\" + line;
    }
    if (!escaped && /^`[+-]>/.test(line)) {
      folded = line[1] === "-";
      line = line.slice(2);
    }
    if (!escaped && line.startsWith("<")) {
      state.depth = 0;
      line = line.slice(1);
    }
    const heading = !escaped && !line.includes("`<") && line.match(/^(>+)(.*)$/);
    if (!escaped && !heading && line.startsWith(">") && line.includes("`<"))
      line = line.replace(/^>+/, "");
    if (heading) {
      state.depth = Math.min(20, heading[1].length);
      line = heading[2];
    }
    if (heading && !line) return;
    if (!escaped && line.startsWith("-")) {
      const divider = Array.from(line.trimEnd());
      append({
        type: "rule",
        depth: state.depth,
        marker: divider.length === 2 ? divider[1] : null,
        style: { ...state.style }
      });
      return;
    }
    if (!escaped && line.startsWith("`(")) {
      appendImage(line, state, append);
      return;
    }
    if (!escaped && line.startsWith("`{")) {
      const parts = line.slice(2, line.lastIndexOf("}")).split("`");
      const interval = Number(parts[1]);
      append({
        type: "partial",
        target: parts[0],
        interval: Number.isFinite(interval) && interval >= 1 ? interval : 0,
        fields: (parts[2] || "").split("|").filter(Boolean),
        depth: state.depth,
        align: state.align
      });
      return;
    }
    const previousStyle = heading ? { ...state.style } : null;
    const tokens = inline(line, state);
    if (heading) state.style = previousStyle;
    const block = {
      type: heading ? "heading" : "line",
      depth: state.depth,
      align: state.align,
      inlines: tokens
    };
    if (heading) {
      block.anchor = tokens.map((token) => token.text || token.label || "").join("").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
      block.folded = folded;
    }
    append(block);
  }
  function appendImage(line, state, append) {
    const parts = line.slice(2, line.lastIndexOf(")")).split("`");
    if (line.lastIndexOf(")") > 2 && parts.length >= 2) {
      const properties = Object.fromEntries(
        parts.slice(1, -1).map((value) => value.split("="))
      );
      append({
        type: "image",
        alt: parts[0].trim(),
        target: parts.at(-1).trim(),
        width: properties.w,
        height: properties.h,
        align: {
          c: "center",
          l: "left",
          r: "right",
          center: "center",
          left: "left",
          right: "right"
        }[properties.a] || state.align,
        depth: state.depth
      });
    }
  }
  function styleElement(element, style = {}) {
    if (style.bold) element.style.fontWeight = "bold";
    if (style.italic) element.style.fontStyle = "italic";
    if (style.underline) element.style.textDecoration = "underline";
    if (style.fg) element.style.color = style.fg;
    if (style.bg) element.style.backgroundColor = style.bg;
  }
  function appendTokens(element, tokens, onLink) {
    for (const token of tokens) {
      let node;
      if (token.type === "anchor") {
        node = document.createElement("span");
        node.dataset.micronAnchor = token.name;
      } else if (token.type === "link") {
        if (/^https?:\/\//i.test(token.target)) {
          node = document.createElement("a");
          node.href = token.target;
          node.target = "_blank";
          node.rel = "noopener noreferrer";
        } else {
          node = document.createElement("button");
          node.type = "button";
          node.onclick = () => onLink(token.target, token.fields, node);
        }
        node.textContent = token.label;
        node.className = "micron-link";
      } else if (token.type === "field") {
        node = document.createElement("label");
        const input = document.createElement(
          token.kind === "text" && token.rows > 1 ? "textarea" : "input"
        );
        input.dataset.micronField = token.name;
        input.setAttribute("aria-label", token.name);
        if (input.tagName === "INPUT") input.type = token.kind;
        if (["radio", "checkbox"].includes(token.kind)) {
          input.name = "micron-" + token.name;
          input.value = token.choice || token.value || "1";
          input.checked = token.checked;
          node.append(input, document.createTextNode(token.value));
        } else {
          input.value = token.value;
          input.style.width = `${token.width}ch`;
          input.style.maxWidth = "100%";
          if (input.tagName === "TEXTAREA") input.rows = Math.min(20, token.rows);
          node.append(input);
        }
      } else {
        node = document.createElement("span");
        node.textContent = token.text;
      }
      styleElement(node, token.style);
      element.append(node);
    }
  }
  function micronArtBlocks(blocks) {
    const result = [];
    for (const block of blocks) {
      const text = block.inlines?.every(
        (token) => ["text", "link"].includes(token.type)
      ) ? block.inlines.map((token) => token.text ?? token.label).join("") : "";
      const previous = result.at(-1);
      const firstRow = previous?.type === "art" ? previous.lines[0].map((token) => token.text ?? token.label ?? "").join("") : "";
      const framedRow = /^[║│┃].*[║│┃]$/.test(text) && /^[╔┌┏]/.test(firstRow) && text.length === firstRow.length;
      const ink = text.replace(/\s/g, "");
      const pixels = ink.match(/[\u2500-\u259f\u2800-\u28ff]/g)?.length || 0;
      const boxRow = pixels >= 2 && pixels >= ink.length / 2;
      const asciiRow = text.length >= 16 && ink.length >= 6 && /^[_/\\|()[\]`'^~+\-= .,]+$/.test(text);
      const paintedSpace = !ink && block.inlines?.some((token) => token.style?.bg) && result.at(-1)?.type === "art";
      if (block.type === "line" && (boxRow || asciiRow || paintedSpace || framedRow)) {
        if (previous?.type === "art" && previous.depth === block.depth && previous.align === block.align)
          previous.lines.push(block.inlines);
        else
          result.push({
            ...block,
            type: "art",
            ascii: asciiRow,
            lines: [block.inlines]
          });
      } else result.push(block);
    }
    return result;
  }
  var artLayouts = /* @__PURE__ */ new WeakMap();
  function fitMicronArt(root) {
    const frames = [...root.querySelectorAll(".micron-art")];
    if (!frames.length) return;
    const fit = () => {
      for (const frame of frames) {
        const grid = frame.firstElementChild;
        const width = frame.clientWidth;
        if (!width || !grid.offsetWidth) continue;
        const scale = Math.min(1, width / grid.offsetWidth);
        grid.style.transform = `scale(${scale})`;
        const height = `${Math.ceil(grid.offsetHeight * scale)}px`;
        if (frame.style.height !== height) frame.style.height = height;
        const remaining = Math.max(0, width - grid.offsetWidth * scale);
        grid.style.marginLeft = `${frame.style.textAlign === "center" ? remaining / 2 : frame.style.textAlign === "right" ? remaining : 0}px`;
      }
    };
    fit();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(fit);
      for (const frame of frames) {
        observer.observe(frame);
        observer.observe(frame.firstElementChild);
      }
      artLayouts.set(root, observer);
    }
  }
  function disposeMicron(root) {
    if (!root) return;
    for (const element of [root, ...root.querySelectorAll("*")]) {
      artLayouts.get(element)?.disconnect();
      artLayouts.delete(element);
    }
  }
  function renderArt(parent, block, onLink) {
    const element = document.createElement("div");
    const grid = document.createElement("div");
    grid.className = "micron-art-grid";
    if (block.ascii) grid.classList.add("micron-ascii-grid");
    for (const tokens of block.lines) {
      const row = document.createElement("div");
      appendTokens(row, tokens, onLink);
      for (const span of row.querySelectorAll("span")) {
        if (span.children.length || !/[\u2800-\u28ff]/.test(span.textContent))
          continue;
        const parts = span.textContent.split(/([\u2800-\u28ff])/);
        span.replaceChildren();
        for (const part of parts) {
          if (!part) continue;
          if (/^[\u2800-\u28ff]$/.test(part)) {
            const cell = document.createElement("span");
            cell.className = "micron-braille-cell";
            cell.textContent = part;
            span.append(cell);
          } else span.append(document.createTextNode(part));
        }
      }
      grid.append(row);
    }
    element.append(grid);
    parent.append(element);
    return element;
  }
  function renderImage(parent, block, onImage) {
    const element = document.createElement("div");
    const image = document.createElement("img");
    image.alt = block.alt;
    image.style.maxWidth = "100%";
    image.style.objectFit = "contain";
    for (const dimension of ["width", "height"]) {
      const value = block[dimension];
      if (value === "n") image.style[dimension] = "auto";
      else if (/^[1-9][0-9]{0,3}%$/.test(value || ""))
        image.style[dimension] = `${Math.min(100, Number(value.slice(0, -1)))}%`;
      else if (/^[1-9][0-9]{0,3}$/.test(value || ""))
        image.style[dimension] = `${value}${dimension === "width" ? "ch" : "em"}`;
    }
    element.append(image);
    parent.append(element);
    if (onImage) onImage(block.target, image);
    return element;
  }
  function renderTable(parent, block, onLink) {
    const element = document.createElement("table");
    element.style.maxWidth = `${block.maxWidth}ch`;
    element.style.width = "100%";
    element.style.tableLayout = "fixed";
    if (block.align === "center") element.style.marginInline = "auto";
    else if (block.align === "right") element.style.marginLeft = "auto";
    block.rows.forEach((row, index) => {
      const tr = document.createElement("tr");
      row.forEach((tokens, column) => {
        const td = document.createElement(
          block.header && index === 0 ? "th" : "td"
        );
        td.style.textAlign = block.columns?.[column] || "left";
        appendTokens(td, tokens, onLink);
        tr.append(td);
      });
      element.append(tr);
    });
    parent.append(element);
    return element;
  }
  function renderMicron(root, source, onLink, onImage = null, onPartial = null) {
    const page = parseMicron(source);
    disposeMicron(root);
    root.replaceChildren();
    root.style.color = page.fg || "";
    root.style.backgroundColor = page.bg || "";
    const folds = [];
    for (const block of micronArtBlocks(page.blocks)) {
      if (block.type === "heading")
        while (folds.length && block.depth <= folds[folds.length - 1].depth)
          folds.pop();
      let parent = folds.length ? folds[folds.length - 1].node : root;
      let element;
      if (block.type === "art") {
        element = renderArt(parent, block, onLink);
      } else if (block.type === "partial") {
        element = document.createElement("div");
        element.textContent = "Loading embedded page\u2026";
        parent.append(element);
        if (onPartial) onPartial(block, element);
        else element.textContent = "Embedded page loading is unavailable";
      } else if (block.type === "image") {
        element = renderImage(parent, block, onImage);
      } else if (block.type === "heading" && block.folded !== null) {
        const details = document.createElement("details");
        details.open = !block.folded;
        if (page.foldGlyphs) {
          details.classList.add("micron-custom-fold");
          details.style.setProperty(
            "--fold-open",
            JSON.stringify(page.foldGlyphs[0])
          );
          details.style.setProperty(
            "--fold-closed",
            JSON.stringify(page.foldGlyphs[1])
          );
        }
        parent.append(details);
        element = document.createElement("summary");
        details.append(element);
        folds.push({ depth: block.depth, node: details });
        appendTokens(element, block.inlines, onLink);
      } else if (block.type === "rule" && block.marker) {
        element = document.createElement("div");
        element.className = "micron-character-rule";
        element.setAttribute("role", "separator");
        styleElement(element, block.style);
        element.textContent = block.marker.repeat(512);
        parent.append(element);
      } else if (block.type === "table") {
        element = renderTable(parent, block, onLink);
      } else {
        element = document.createElement(
          block.type === "pre" ? "pre" : block.type === "rule" ? "hr" : block.type === "heading" ? `h${Math.max(1, Math.min(6, block.depth))}` : "div"
        );
        if (block.inlines) appendTokens(element, block.inlines, onLink);
        else if (block.text) element.textContent = block.text;
        parent.append(element);
      }
      if (block.type === "rule") styleElement(element, block.style);
      element.classList.add("micron-" + block.type);
      element.style.textAlign = block.align || "left";
      element.style.marginInline = `${Math.max(0, block.depth - 1) * 2}ch`;
      if (block.type === "table") {
        if (block.align === "center") element.style.marginInline = "auto";
        else if (block.align === "right") element.style.marginLeft = "auto";
      }
      if (block.anchor) element.dataset.micronAnchor = block.anchor;
    }
    fitMicronArt(root);
  }
  function collectMicronFields(root, selectors) {
    const data = /* @__PURE__ */ Object.create(null);
    for (const entry of selectors) {
      const split = entry.indexOf("=");
      if (split > 0)
        data["var_" + entry.slice(0, split)] = entry.slice(split + 1);
    }
    for (const input of root.querySelectorAll("[data-micron-field]")) {
      const name = input.dataset.micronField;
      if (!selectors.includes("*") && !selectors.includes(name)) continue;
      if (["checkbox", "radio"].includes(input.type) && !input.checked) continue;
      const key2 = "field_" + name;
      data[key2] = input.type === "checkbox" && data[key2] ? data[key2] + "," + input.value : input.value;
    }
    return data;
  }

  // ui/browser-ui.js
  var sessions = /* @__PURE__ */ new Map();
  var generation = 0;
  var timer2 = null;
  var currentJob = null;
  var finishLoading = () => {
  };
  var pendingNavigation = null;
  var onMessage;
  var nodeSignature = "";
  var selectedBrowseKinds;
  var discoveredPage = 0;
  var discoveredQuery = "";
  function browseSelection() {
    if (!selectedBrowseKinds) {
      try {
        selectedBrowseKinds = loadBrowseKinds(localStorage);
      } catch {
        selectedBrowseKinds = new Set(browseKinds.map((item) => item.kind));
      }
    }
    return selectedBrowseKinds;
  }
  var frameContext = null;
  var mountedOwner = null;
  var pagePartials = null;
  function resetBrowser() {
    leaveBrowser();
    frameContext = null;
    mountedOwner = null;
    disposeMicron($("browser-document"));
    $("browse-detail").replaceChildren();
  }
  function session() {
    const owner = model.active.id;
    if (!sessions.has(owner))
      sessions.set(owner, {
        history: [],
        index: -1,
        bookmarks: []
      });
    return sessions.get(owner);
  }
  function initBrowser(callbacks) {
    onMessage = callbacks.onMessage;
    window.addEventListener("message", receiveFrameNavigation);
    const body = document.querySelector(".app-body");
    const resize = $("sidebar-resize");
    const saveWidth = (value) => {
      const width = Math.max(180, Math.min(430, value));
      body.style.setProperty("--sidebar-width", width + "px");
      resize.setAttribute("aria-valuenow", String(width));
      try {
        localStorage.setItem("cixnet-sidebar-width", String(width));
      } catch {
      }
    };
    try {
      saveWidth(Number(localStorage.getItem("cixnet-sidebar-width")) || 260);
      body.classList.toggle(
        "sidebar-collapsed",
        localStorage.getItem("cixnet-sidebar-hidden") === "true"
      );
    } catch {
      saveWidth(260);
    }
    $("sidebar-toggle").onclick = toggleSidebar;
    resize.onpointerdown = (event) => {
      resize.setPointerCapture(event.pointerId);
      resize.onpointermove = (move) => saveWidth(move.clientX - body.getBoundingClientRect().left);
      resize.onpointerup = () => {
        resize.onpointermove = null;
      };
      resize.onlostpointercapture = () => {
        resize.onpointermove = null;
      };
    };
    resize.onkeydown = (event) => {
      if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
        event.preventDefault();
        saveWidth(
          Number(resize.getAttribute("aria-valuenow")) + (event.key === "ArrowLeft" ? -10 : 10)
        );
      }
    };
  }
  function leaveBrowser() {
    pagePartials?.close();
    pagePartials = null;
    finishLoading();
    frameContext?.finishActivity?.();
    pendingNavigation = null;
    generation++;
    clearTimeout(timer2);
    if (currentJob) api("browser/cancel", currentJob).catch(() => {
    });
    currentJob = null;
  }
  function renderBrowse() {
    if (mountedOwner === model.active.id) {
      renderBrowseNodes();
      updateButtons();
      return;
    }
    resetBrowser();
    mountedOwner = model.active.id;
    const state = session();
    $("browse-detail").innerHTML = `<section class="nomad-browser"><header class="browser-toolbar">
    <div class="browser-topline"><button type="button" id="browser-nodes" title="Show sites" aria-label="Show sites">\u2630</button><button type="button" id="browser-back" title="Back" aria-label="Previous page">\u2190</button><button type="button" id="browser-forward" title="Forward" aria-label="Next page">\u2192</button><button type="button" id="browser-reload" title="Refresh" aria-label="Reload page">\u21BB</button>
    <form id="browser-address-form" class="address-bar"><input id="browser-address" aria-label="Network address" placeholder="Enter a name or address" autocomplete="off" required><button type="button" id="browser-identify" aria-label="Identify to site" aria-pressed="false" title="Identify to site as ${escapeHTML(model.active.nickname)}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3.5"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/></svg></button><button type="button" id="browser-bookmark" aria-label="Bookmark page" title="Bookmark page">\u2606</button></form>
    <button type="button" id="browser-external" title="Open in external browser" aria-label="Open in external browser">\u2197</button><button type="button" id="browser-dns" title="Name servers">DNS</button><button type="button" id="browser-source" title="View source" aria-label="View source">&lt;/&gt;</button><button type="button" id="browser-stop" hidden aria-label="Stop loading">\xD7</button></div><p id="browser-status" role="status"></p></header>
    <div id="browser-document" class="micron-document"><h1>Browse the network</h1><p>Choose a discovered node or enter its page destination address.</p><p>Use the node address, not its identity hash or messaging address.</p></div></section>`;
    $("browser-dns").onclick = () => renderDNS();
    bindSiteControls(state);
    bindNavigation(state);
    $("browser-source").onclick = () => showPageSource(state);
    renderBrowseNodes();
    if (state.index >= 0) paint2(state.history[state.index]);
    updateButtons();
    const owner = model.active.id;
    api("browser/bookmarks", { owner }).then((result) => {
      if (model.active?.id !== owner) return;
      state.bookmarks = result.bookmarks;
      if (model.tab === "browse") {
        renderBrowseNodes();
        updateButtons();
      }
    }).catch((error) => showToast(error.message));
  }
  function bindSiteControls(state) {
    $("browser-external").onclick = async () => {
      const page = state.history[state.index];
      if (!page) return;
      try {
        const named = page.url.startsWith("nomadpl://") ? page.url : page.resolved;
        const result = await api("browser/external", {
          owner: model.active.id,
          url: named,
          identify: page.identify,
          launch: true
        });
        if (!model.active || state !== session() || state.history[state.index] !== page || model.tab !== "browse")
          return;
        if (result.launched) {
          showToast("External browser bridge opened. Keep ciXnet running.");
          return;
        }
        const link = document.createElement("a");
        link.href = result.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open local browser bridge";
        $("browser-status").replaceChildren(link);
      } catch (error) {
        showToast(error.message);
      }
    };
    $("browser-identify").setAttribute(
      "aria-pressed",
      String(state.history[state.index]?.identify || false)
    );
    $("browser-identify").onclick = async () => {
      const page = state.history[state.index];
      if (!page) return;
      try {
        const choice = await api("browser/identify", {
          owner: model.active.id,
          url: page.identityURL || page.url,
          identify: !page.identify
        });
        page.identify = choice.identify;
        if (state.history[state.index] !== page || !model.active || state !== session())
          return;
        $("browser-identify").setAttribute("aria-pressed", String(page.identify));
        showToast(
          page.identify ? "Identify enabled for this node" : "Identify disabled for this node"
        );
      } catch (error) {
        showToast(error.message);
      }
    };
  }
  function bindNavigation(state) {
    $("browser-address-form").onsubmit = (event) => {
      event.preventDefault();
      openBrowserURL($("browser-address").value);
    };
    $("browser-nodes").onclick = toggleSidebar;
    $("browser-back").onclick = () => showHistory(state.index - 1);
    $("browser-forward").onclick = () => showHistory(state.index + 1);
    $("browser-reload").onclick = () => {
      if (state.index >= 0)
        openBrowserURL(state.history[state.index].url, null, true);
    };
    $("browser-stop").onclick = () => {
      if (frameContext?.frame.isConnected && frameContext.channel) {
        frameContext.frame.contentWindow.postMessage(
          { type: "cixnet-stop", channel: frameContext.channel },
          frameContext.origin
        );
      }
      leaveBrowser();
      $("browser-status").textContent = "Request cancelled";
      $("browser-stop").hidden = true;
    };
    $("browser-bookmark").onclick = bookmarkCurrent;
  }
  async function showPageSource(state) {
    if (state.index < 0) return;
    const page = state.history[state.index];
    const owner = model.active.id;
    try {
      const source = page.frame ? (await api("browser/source", {
        owner,
        url: page.sourceResolved || page.resolved,
        source_id: page.sourceId,
        identify: page.identify
      })).source : page.source;
      if (model.active?.id !== owner || model.tab !== "browse") return;
      if (state.history[state.index] !== page) return;
      const dialog2 = document.createElement("dialog");
      dialog2.className = "source-dialog";
      const close = document.createElement("button");
      close.textContent = "Close source";
      const pre = document.createElement("pre");
      pre.textContent = source;
      close.onclick = () => dialog2.close();
      dialog2.onclose = () => dialog2.remove();
      dialog2.append(close, pre);
      document.body.append(dialog2);
      dialog2.showModal();
    } catch (error) {
      showToast(error.message);
    }
  }
  function updateButtons() {
    if (!$("browser-back")) return;
    const state = session();
    const unsynced = Boolean(
      state.history[state.index]?.frame && frameContext?.frame.isConnected && frameContext.unsynced
    );
    $("browser-source").disabled = state.index < 0 || unsynced;
    $("browser-external").disabled = state.index < 0 || unsynced;
    $("browser-back").disabled = state.index <= 0;
    $("browser-forward").disabled = state.index >= state.history.length - 1;
    $("browser-reload").disabled = state.index < 0;
    $("browser-bookmark").disabled = state.index < 0;
    const marked = state.index >= 0 && state.bookmarks.some((item) => item.url === state.history[state.index].url);
    $("browser-bookmark").textContent = marked ? "\u2605" : "\u2606";
    $("browser-bookmark").title = marked ? "Remove bookmark" : unsynced ? "Bookmark address shown" : "Bookmark page";
    $("browser-bookmark").setAttribute(
      "aria-label",
      marked ? "Remove bookmark" : unsynced ? "Bookmark address shown" : "Bookmark page"
    );
  }
  function renderBrowseNodes() {
    if (model.tab !== "browse" || !model.active) return;
    const state = session();
    const query = $("search").value.toLowerCase();
    const selectedKinds = browseSelection();
    const pageQuery = JSON.stringify([
      query,
      [...selectedKinds],
      model.active.id
    ]);
    if (pageQuery !== discoveredQuery) {
      discoveredQuery = pageQuery;
      discoveredPage = 0;
    }
    const nodes = discoveredNodes(model.network.announces, selectedKinds);
    const signature2 = JSON.stringify([
      state.bookmarks,
      [...selectedKinds],
      state.history[state.index]?.url,
      nodes.map(({ address, display_name, kind, received }) => ({
        address,
        display_name,
        kind,
        freshness: freshness(received)
      })),
      query,
      model.active.id,
      discoveredPage
    ]);
    if (signature2 === nodeSignature && $("list-content").querySelector(".browser-list-heading"))
      return;
    nodeSignature = signature2;
    $("list-content").dataset.browserNodes = "true";
    $("list-content").replaceChildren();
    for (const [title, entries] of [
      [
        "Bookmarks",
        state.bookmarks.map((item) => ({
          ...item,
          name: bookmarkName(item, model.network.announces)
        }))
      ],
      [
        "Discovered nodes",
        nodes.map((item) => ({
          name: item.display_name || "Unnamed station",
          kind: item.kind,
          received: item.received,
          address: item.address,
          url: item.kind === "nomadpl" ? `nomadpl://${item.address}/` : `${item.address}:/page/index.mu`
        }))
      ]
    ]) {
      const heading = document.createElement("h3");
      heading.className = "browser-list-heading";
      heading.textContent = title;
      $("list-content").append(heading);
      if (title === "Discovered nodes") {
        appendFilters(heading, selectedKinds);
      }
      let matching = entries.filter(
        (item) => `${item.name} ${item.url}`.toLowerCase().includes(query)
      );
      if (title === "Discovered nodes") {
        matching = paginateNodes(matching);
      }
      for (const entry of matching) appendNode(entry, state);
      if (!matching.length) {
        const empty = document.createElement("p");
        empty.className = "browser-list-empty";
        empty.textContent = query ? "No matches" : title === "Bookmarks" ? "Use \u2606 to save a page." : !selectedKinds.size ? "All service types are hidden." : "No matching services discovered yet.";
        $("list-content").append(empty);
      }
    }
  }
  function appendFilters(heading, selectedKinds) {
    const filters = document.createElement("div");
    filters.className = "browse-kind-filters";
    filters.setAttribute("role", "group");
    filters.setAttribute("aria-label", "Show discovered services");
    for (const item of browseKinds) {
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "browse-kind-filter entry-" + { lxmf: "station", node: "nomadnet", nomadpl: "nomadpl" }[item.kind];
      const enabled = selectedKinds.has(item.kind);
      toggle.setAttribute("aria-label", item.label);
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.title = `${enabled ? "Hide" : "Show"} ${item.label}`;
      toggle.innerHTML = serviceIcon(item.icon);
      toggle.onclick = () => {
        if (selectedKinds.has(item.kind)) selectedKinds.delete(item.kind);
        else selectedKinds.add(item.kind);
        try {
          saveBrowseKinds(localStorage, selectedKinds);
        } catch {
        }
        renderBrowseNodes();
        $("list-content").querySelector(`[aria-label="${item.label}"]`)?.focus();
      };
      filters.append(toggle);
    }
    heading.classList.add("browser-discovered-heading");
    heading.append(filters);
  }
  function paginateNodes(matching) {
    const pages = Math.max(1, Math.ceil(matching.length / 100));
    discoveredPage = Math.min(discoveredPage, pages - 1);
    const navigation = document.createElement("div");
    navigation.className = "announce-page";
    navigation.setAttribute("aria-label", "Discovered node pages");
    const count = document.createElement("span");
    count.textContent = `${discoveredPage + 1} / ${pages} \xB7 ${matching.length}`;
    for (const [label, direction] of [
      ["Previous", -1],
      ["Next", 1]
    ]) {
      const button = document.createElement("button");
      button.textContent = label;
      button.disabled = direction < 0 ? discoveredPage === 0 : discoveredPage === pages - 1;
      button.onclick = () => {
        discoveredPage += direction;
        renderBrowseNodes();
        $("list-content").scrollTop = 0;
      };
      navigation.append(button);
    }
    navigation.insertBefore(count, navigation.lastChild);
    $("list-content").append(navigation);
    return matching.slice(discoveredPage * 100, (discoveredPage + 1) * 100);
  }
  function appendNode(entry, state) {
    const button = document.createElement("button");
    button.className = "browser-site";
    button.title = entry.url;
    if (entry.received) applyFreshness(button, entry.received);
    const name = document.createElement("strong");
    name.textContent = entry.name.replace(/^nomadpl:\/\//, "").replace(/\/$/, "").replace(/[0-9a-f]{32}/gi, (hash) => hash.slice(0, 6) + "\u2026");
    const address = document.createElement("small");
    const kind = entry.kind === "lxmf" ? "station" : entry.url.startsWith("nomadpl://") ? "nomadpl" : "nomadnet";
    button.classList.add("entry-" + kind);
    const selected = entry.url === state.history[state.index]?.url;
    button.classList.toggle("entry-selected", selected);
    button.setAttribute("aria-current", selected ? "page" : "false");
    address.className = "entry-kind";
    address.textContent = {
      station: "Station",
      nomadpl: "NomadPL",
      nomadnet: "NomadNet"
    }[kind];
    button.append(name, address);
    button.onclick = () => kind === "station" ? onMessage(entry.address) : openBrowserURL(entry.url);
    $("list-content").append(button);
  }
  function paintFrame(page) {
    const frame = document.createElement("iframe");
    frame.title = "NomadPL page";
    frame.className = "nomadpl-frame";
    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-forms allow-same-origin allow-downloads"
    );
    frameContext = {
      frame,
      owner: model.active.id,
      origin: new URL(page.frame).origin,
      id: crypto.randomUUID(),
      logicalHost: new URL(page.url).hostname,
      destination: new URL(page.resolved || page.url).hostname
    };
    const context = frameContext;
    context.finishActivity = beginActivity("Loading NomadPL page");
    finishLoading = () => context.finishActivity();
    frame.onload = () => {
      if (frameContext !== context || !frame.isConnected) return;
      context.finishActivity();
      context.loading = false;
      $("browser-stop").hidden = true;
      const loaded = Date.now();
      setTimeout(() => {
        if (frameContext !== context || !frame.isConnected || context.reportAt && context.reportAt >= loaded - 1e3)
          return;
        context.unsynced = true;
        $("browser-status").textContent = "Navigation sync unavailable: this page may block scripts or have left NomadPL.";
        updateButtons();
      }, 1200);
    };
    page.frameRun = frameContext.id;
    page.navId = null;
    frame.src = page.frame;
    $("browser-document").replaceChildren(frame);
    $("browser-status").textContent = "Loading NomadPL page\u2026";
    $("browser-stop").hidden = false;
    updateButtons();
    renderBrowseNodes();
  }
  function paint2(page) {
    disposeMicron($("browser-document"));
    pagePartials?.close();
    pagePartials = null;
    $("browser-address").value = page.url;
    $("browser-identify").setAttribute(
      "aria-pressed",
      String(page.identify || false)
    );
    $("browser-document").dataset.source = "false";
    if (page.sourceView) {
      const pre = document.createElement("pre");
      pre.textContent = page.source;
      $("browser-document").replaceChildren(pre);
      $("browser-status").textContent = "Page source";
      updateButtons();
      return;
    }
    if (page.frame) return paintFrame(page);
    try {
      const root = $("browser-document");
      const owner = model.active.id;
      const trimImages = () => {
        const older = [...sessions.values()].flatMap((state) => state.history).filter((item) => item !== page);
        trimImageCaches([...older, page]);
      };
      const renderFragment = (element, source, base, depth) => renderMicron(
        element,
        source,
        (target, fields, origin) => navigateLink(target, fields, base, origin),
        (target, image) => {
          const absolute = target.startsWith(":/") ? base.split(":")[0] + target : target.startsWith("/") ? base.split(":")[0] + ":" + target : target;
          loadMicronImage(page, absolute, image, trimImages);
        },
        (block, node) => pagePartials.add(block, node, base, depth)
      );
      pagePartials = new MicronPartials({
        request: (url, base, data, signal) => queueNativeAsset(
          () => requestPartial(api, owner, page.identify, url, base, data, signal)
        ),
        render: renderFragment,
        visible: () => !document.hidden && model.tab === "browse" && model.active?.id === owner,
        fields: (selectors) => collectMicronFields(root, selectors)
      });
      renderMicron(
        root,
        page.source,
        (target, fields, origin) => navigateLink(target, fields, null, origin),
        (target, image) => loadMicronImage(page, target, image, trimImages),
        (block, node) => pagePartials.add(block, node, page.resolved || page.url)
      );
    } catch (error) {
      $("browser-document").textContent = error.message;
      $("browser-status").textContent = "This page could not be rendered. View source is still available.";
      updateButtons();
      return;
    }
    $("browser-status").textContent = "";
    updateButtons();
    renderBrowseNodes();
  }
  function showHistory(index) {
    const state = session();
    if (index < 0 || index >= state.history.length) return;
    leaveBrowser();
    const target = state.history[index];
    if (frameContext?.frame.isConnected && target.frameRun === frameContext.id && target.navId) {
      frameContext.frame.contentWindow.postMessage(
        {
          type: "cixnet-history",
          channel: frameContext.channel,
          delta: index - state.index
        },
        frameContext.origin
      );
      return;
    }
    state.index = index;
    paint2(target);
  }
  function jump(anchor, origin = null) {
    jumpMicronAnchor($("browser-document"), anchor, origin);
  }
  function navigateLink(target, fields = [], base = null, origin = null) {
    if (target.startsWith("p:")) {
      pagePartials?.refresh(target.slice(2).split(/[,|]/));
      return;
    }
    if (target.startsWith("#")) {
      jump(target.slice(1), origin);
      return;
    }
    const message = lxmfAddress(target);
    if (message) {
      onMessage(message);
      return;
    }
    const data = fields.length ? collectMicronFields($("browser-document"), fields) : null;
    openBrowserURL(target, data, false, false, base);
  }
  function rememberPage(state, page, replace) {
    if (replace && state.index >= 0) state.history[state.index] = page;
    else {
      state.history.splice(state.index + 1);
      state.history.push(page);
      if (state.history.length > 30) state.history.shift();
      state.index = state.history.length - 1;
    }
  }
  async function openBrowserURL(url, data = null, replace = false, sourceView = false, requestBase = null) {
    if (model.tab !== "browse" || !$("browser-document")) return;
    try {
      const native = nomadnetLink(url);
      if (native) {
        if (native.data && data)
          throw new Error("Conflicting NomadNet link variables");
        url = native.url;
        data = native.data || data;
      }
    } catch (error) {
      showToast(error.message);
      return;
    }
    const recipient = lxmfAddress(url);
    if (recipient) {
      onMessage(recipient);
      return;
    }
    const navigationKey = JSON.stringify([
      model.active.id,
      url,
      data,
      sourceView
    ]);
    if (pendingNavigation === navigationKey) return;
    leaveBrowser();
    pendingNavigation = navigationKey;
    const ticket = generation;
    const owner = model.active.id;
    const state = session();
    const base = requestBase || state.history[state.index]?.resolved || state.history[state.index]?.url;
    const anchor = url.includes("#") ? url.slice(url.indexOf("#") + 1) : data?.var_anchor ?? null;
    document.querySelector(".app-body").classList.add("mobile-content");
    $("browser-stop").hidden = false;
    $("browser-status").textContent = "Finding node\u2026";
    const endActivity = beginActivity("Loading page");
    const finish = () => {
      endActivity();
      if (ticket === generation) pendingNavigation = null;
    };
    finishLoading = finish;
    const active = () => ticket === generation && model.active?.id === owner;
    try {
      const choice = await api("browser/identify", { owner, url, base });
      if (!active()) return;
      const identify = choice.identify;
      $("browser-identify").setAttribute("aria-pressed", String(identify));
      const job = await api("browser/open", {
        owner,
        url,
        base,
        data,
        identify,
        source: sourceView
      });
      if (!active()) {
        api("browser/cancel", { owner, id: job.id }).catch(() => {
        });
        return;
      }
      currentJob = { owner, id: job.id };
      await pollPage({ owner, id: job.id }, active, finish, (result) => {
        const page = {
          url: result.requested_url || result.url,
          resolved: result.url,
          source: result.source,
          frame: result.frame,
          sourceView,
          identify,
          identityURL: choice.url
        };
        rememberPage(state, page, replace);
        paint2(page);
        if (anchor !== null) jump(anchor);
      });
    } catch (error) {
      if (active()) {
        $("browser-status").textContent = error.message;
        $("browser-stop").hidden = true;
        finish();
      }
    }
  }
  async function pollPage(job, active, finish, showPage) {
    const poll2 = async () => {
      if (!active()) return;
      try {
        const result = await api("browser/status", job);
        if (!active()) return;
        if (result.phase === "done") {
          if (result.download) {
            await savePageDownload(job, result.download, active);
            if (!active()) return;
          }
          api("browser/cancel", job).catch(() => {
          });
          currentJob = null;
          $("browser-stop").hidden = true;
          finish();
          if (!result.download) showPage(result);
          return;
        }
        if (["error", "cancelled"].includes(result.phase))
          throw new Error(result.error || "Request cancelled");
        $("browser-status").textContent = `${{ finding_path: "Finding route", connecting: "Establishing encrypted link", requesting: "Waiting for page", receiving: "Receiving page" }[result.phase] || result.phase}\u2026 ${result.progress ? `${Math.round(result.progress * 100)}%` : ""}`;
        timer2 = setTimeout(poll2, 700);
      } catch (error) {
        if (active()) {
          $("browser-status").textContent = error.message;
          $("browser-stop").hidden = true;
          finish();
          if (currentJob) api("browser/cancel", job).catch(() => {
          });
          currentJob = null;
        }
      }
    };
    await poll2();
  }
  async function savePageDownload(job, download, active) {
    const response = await apiResponse("browser/download", job);
    if (!response.ok) throw new Error("Could not retrieve the downloaded file");
    if (!active()) return;
    const blob = await response.blob();
    if (!active()) return;
    await saveBlob(blob, download.name);
    if (!active()) return;
    $("browser-status").textContent = `Downloaded ${download.name} \xB7 ${download.size.toLocaleString()} bytes`;
  }
  async function bookmarkCurrent() {
    const state = session();
    const page = state.history[state.index];
    if (!page) return;
    const owner = model.active.id;
    const existing = state.bookmarks.find((item) => item.url === page.url);
    const button = $("browser-bookmark");
    if (button.disabled) return;
    button.disabled = true;
    const suggested = bookmarkName({ url: page.url }, model.network.announces);
    const name = existing?.name || page.title?.slice(0, 100) || (suggested !== page.url ? suggested.slice(0, 100) : "") || $("browser-document").querySelector("h1,h2,h3,summary")?.textContent.slice(0, 100) || page.url.slice(0, 100);
    try {
      const result = await api("browser/bookmark", {
        owner,
        url: page.url,
        name,
        remove: Boolean(existing)
      });
      state.bookmarks = result.bookmarks;
      showToast(existing ? "Removed from favourites" : "Saved to favourites");
      if (model.active?.id === owner && model.tab === "browse") {
        renderBrowseNodes();
        updateButtons();
      }
    } catch (error) {
      showToast(error.message);
    } finally {
      if (model.active?.id === owner && model.tab === "browse") updateButtons();
    }
  }
  async function renderDNS(address = null) {
    leaveBrowser();
    $("browser-stop").hidden = true;
    const owner = model.active.id;
    try {
      const result = await api("dns/list", { owner });
      if (owner !== model.active?.id || model.tab !== "browse") return;
      const root = $("browser-document");
      root.innerHTML = `<h1>Name servers</h1><p>Saved servers apply to all identities on this client and survive restarts. A local suffix selects a server: home.cix asks the .cix server for home. For a record named home.ret, use home.ret.cix.</p><form id="dns-form"><label>Server destination<input id="dns-address" required pattern="[a-fA-F0-9]{32}" maxlength="32"></label><label>Local suffix<input id="dns-suffix" value=".cix" required maxlength="33"></label><button class="primary">Save DNS server</button></form><h2>Saved servers</h2><div id="dns-saved"></div><h2>Discovered servers</h2><div id="dns-discovered"></div><p>Discovery listens for announcements; servers are never selected automatically.</p>`;
      if (address) {
        $("dns-address").value = address;
        $("dns-suffix").focus();
      }
      for (const server of result.saved) {
        const row = document.createElement("p");
        const remove = document.createElement("button");
        row.textContent = `.${server.suffix} \u2192 ${server.address} `;
        remove.textContent = "Remove";
        remove.onclick = async () => {
          try {
            await api("dns/save", { owner, suffix: server.suffix, remove: true });
            await renderDNS();
          } catch (error) {
            showToast(error.message);
          }
        };
        row.append(remove);
        $("dns-saved").append(row);
      }
      for (const server of result.discovered) {
        const button = document.createElement("button");
        button.textContent = `${server.name} \xB7 ${server.address}`;
        button.onclick = () => {
          $("dns-address").value = server.address;
          $("dns-suffix").focus();
        };
        $("dns-discovered").append(button);
      }
      if (!result.discovered.length)
        $("dns-discovered").textContent = "No DNS announcements yet. You can add a known server address.";
      $("dns-form").onsubmit = async (event) => {
        event.preventDefault();
        try {
          await api("dns/save", {
            owner,
            address: $("dns-address").value.trim(),
            suffix: $("dns-suffix").value.trim()
          });
          await renderDNS();
          showToast("DNS server saved");
        } catch (error) {
          showToast(error.message);
        }
      };
    } catch (error) {
      showToast(error.message);
    }
  }
  function toggleSidebar() {
    const body = document.querySelector(".app-body");
    if (window.matchMedia("(max-width: 760px)").matches) {
      body.classList.remove("sidebar-collapsed");
      body.classList.toggle("mobile-content");
    } else {
      body.classList.toggle("sidebar-collapsed");
      try {
        localStorage.setItem(
          "cixnet-sidebar-hidden",
          String(body.classList.contains("sidebar-collapsed"))
        );
      } catch {
      }
    }
  }
  function receiveFrameNavigation(event) {
    const context = frameContext;
    if (!context || !context.frame.isConnected || event.source !== context.frame.contentWindow || event.origin !== context.origin || model.active?.id !== context.owner)
      return;
    const data = event.data;
    if (!data || typeof data !== "object" || typeof data.channel !== "string" || !/^\/\.cixnet-navigation-[a-f0-9]{32}\.js$/.test(data.channel))
      return;
    if (context.channel && context.channel !== data.channel) return;
    context.channel = data.channel;
    if (data.type === "cixnet-download-progress") {
      downloadProgress(
        String(data.name || "File").slice(0, 180),
        Number(data.received),
        Number(data.total)
      );
      return;
    }
    if (data.type === "cixnet-download-ready") {
      if (data.blob instanceof Blob && data.blob.size <= 64 * 1024 * 1024)
        saveBlob(data.blob, String(data.name || "download").slice(0, 180)).catch(
          () => {
          }
        );
      return;
    }
    if (data.type === "cixnet-download-error") {
      finishDownload(String(data.error || "Download failed").slice(0, 250));
      return;
    }
    if (data.type === "cixnet-loading") {
      if (!context.loading) {
        context.finishActivity();
        context.finishActivity = beginActivity("Loading NomadPL page");
        context.loading = true;
      }
      $("browser-status").textContent = "Waiting for NomadPL page\u2026";
      $("browser-stop").hidden = false;
      return;
    }
    if (data.type === "cixnet-loaded") {
      context.finishActivity();
      context.loading = false;
      $("browser-status").textContent = "";
      $("browser-stop").hidden = true;
      return;
    }
    if (data.type === "cixnet-open") {
      if (typeof data.href !== "string" || data.href.length > 2048) return;
      const recipient = lxmfAddress(data.href);
      if (recipient) onMessage(recipient);
      else if (/^(nomadpl|nomadnet):\/\//i.test(data.href))
        openBrowserURL(data.href);
      return;
    }
    recordFrameNavigation(context, data);
  }
  function recordFrameNavigation(context, data) {
    if (data.type !== "cixnet-navigation" || typeof data.href !== "string" || data.href.length > 8192 || typeof data.id !== "string" || data.id.length > 100)
      return;
    let actual;
    try {
      actual = new URL(data.href);
    } catch {
      return;
    }
    if (actual.origin !== context.origin) return;
    context.reportAt = Date.now();
    context.unsynced = false;
    let sourceURL;
    try {
      sourceURL = new URL(data.sourceHref || data.href);
    } catch {
      return;
    }
    if (sourceURL.origin !== context.origin) return;
    const sourceResolved = `nomadpl://${context.destination}${sourceURL.pathname}${sourceURL.search}`;
    const path = actual.pathname + actual.search + actual.hash;
    const resolved = `nomadpl://${context.destination}${path}`;
    const state = session();
    const current = state.history[state.index];
    if (!current?.frame || current.frameRun !== context.id) return;
    const page = {
      ...current,
      url: `nomadpl://${context.logicalHost}${path}`,
      resolved,
      frame: actual.href,
      navId: data.id,
      sourceResolved,
      sourceId: typeof data.sourceId === "string" && /^[a-f0-9]{32}$/.test(data.sourceId) ? data.sourceId : void 0,
      title: typeof data.title === "string" ? data.title.slice(0, 100) : ""
    };
    const prior = state.history.findIndex(
      (entry) => entry.frameRun === context.id && entry.navId === data.id && entry.resolved === resolved
    );
    if (data.mode === "replace") {
      state.history[state.index] = page;
    } else if (prior >= 0) {
      state.index = prior;
      state.history[prior] = page;
    } else if (!current.navId || current.navId === data.id && current.resolved === resolved)
      state.history[state.index] = page;
    else {
      state.history.splice(state.index + 1);
      state.history.push(page);
      if (state.history.length > 30) state.history.shift();
      state.index = state.history.length - 1;
    }
    $("browser-address").value = page.url;
    $("browser-status").textContent = "";
    updateButtons();
    renderBrowseNodes();
  }
  function browserMemoryInfo() {
    const images = /* @__PURE__ */ new Set();
    let pages = 0, sourceBytes = 0;
    for (const state of sessions.values()) {
      pages += state.history.length;
      for (const page of state.history) {
        sourceBytes += new TextEncoder().encode(page.source || "").length;
        for (const blob of page.images?.values() || []) images.add(blob);
      }
    }
    return {
      pages,
      sourceBytes,
      imageBytes: [...images].reduce((sum, blob) => sum + blob.size, 0)
    };
  }

  // ui/chat-settings.js
  init_core();
  var chatColors = [
    ["sage", "Sage", "#88ad91"],
    ["mint", "Mint", "#68b49a"],
    ["teal", "Teal", "#62a9b1"],
    ["sky", "Sky", "#78a9cf"],
    ["blue", "Blue", "#879ed2"],
    ["lavender", "Lavender", "#a497ce"],
    ["lilac", "Lilac", "#bc94bf"],
    ["rose", "Rose", "#cb929f"],
    ["peach", "Peach", "#ce9f83"],
    ["sand", "Sand", "#baa373"],
    ["lemon", "Lemon", "#b8b577"],
    ["olive", "Olive", "#9eaf7c"]
  ];
  function isMuted(preference, now = Date.now()) {
    const until = preference?.muted_until || 0;
    return until === -1 || until * 1e3 > now;
  }
  function muteUntil(choice, now = /* @__PURE__ */ new Date()) {
    if (choice === "forever") return -1;
    if (choice === "off") return 0;
    if (choice === "morning") {
      const morning = new Date(now);
      morning.setHours(8, 0, 0, 0);
      if (morning <= now) morning.setDate(morning.getDate() + 1);
      return morning.getTime() / 1e3;
    }
    return now.getTime() / 1e3 + Number(choice) * 3600;
  }
  function applyChatColor(element, color) {
    const tint = chatColors.find(([id]) => id === color)?.[2];
    if (tint) element.style.setProperty("--chat-tint", tint);
    else element.style?.removeProperty("--chat-tint");
    element.classList.toggle("chat-colored", !!tint);
  }
  function preferenceDialog(peer, title, choices, changed) {
    const owner = model.active.id;
    const modal = $("compose-dialog");
    modal.innerHTML = `<div class="dialog-top"><h2>${title}</h2><button data-close aria-label="Close">\xD7</button></div><div class="chat-setting-choices"></div><p class="error" role="alert"></p>`;
    const list = modal.querySelector(".chat-setting-choices");
    const current = () => model.active?.id === owner && modal.open && modal.querySelector(".chat-setting-choices") === list;
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.setAttribute("aria-pressed", String(choice.selected));
      if (choice.color) applyChatColor(button, choice.color);
      button.onclick = async () => {
        if (!current() || button.disabled) return;
        const controls = [...list.querySelectorAll("button")];
        controls.forEach((item) => item.disabled = true);
        try {
          const result = await api("messaging/preferences", {
            owner,
            peer,
            ...choice.value()
          });
          if (!current()) return;
          model.chatPreferences = result.preferences;
          modal.close();
          changed();
        } catch (error) {
          if (current())
            modal.querySelector(".error").textContent = error.message;
        } finally {
          controls.forEach((item) => item.disabled = false);
        }
      };
      list.append(button);
    }
    showDialog("compose-dialog");
  }
  function muteChat(peer, changed) {
    const preference = model.chatPreferences?.[peer];
    preferenceDialog(
      peer,
      "Mute notifications",
      [
        {
          label: "Notifications on",
          selected: !isMuted(preference),
          value: () => ({ muted_until: 0 })
        },
        ...[
          ["1", "1 hour"],
          ["6", "6 hours"],
          ["24", "24 hours"],
          ["morning", "Until 8 am"],
          ["forever", "Indefinitely"]
        ].map(([id, label]) => ({
          label,
          selected: id === "forever" && preference?.muted_until === -1,
          value: () => ({ muted_until: muteUntil(id) })
        }))
      ],
      changed
    );
  }
  function colorChat(peer, changed) {
    const selected = model.chatPreferences?.[peer]?.color || "";
    preferenceDialog(
      peer,
      "Chat color",
      [
        { label: "Default", selected: !selected, value: () => ({ color: "" }) },
        ...chatColors.map(([id, label]) => ({
          label,
          color: id,
          selected: selected === id,
          value: () => ({ color: id })
        }))
      ],
      changed
    );
  }
  async function chatInfo(peer, message = null) {
    const owner = model.active.id;
    const modal = $("compose-dialog");
    modal.innerHTML = `<div class="dialog-top"><h2>${message ? "Message info" : "Chat info"}</h2><button data-close aria-label="Close">\xD7</button></div><div class="chat-debug-info" aria-live="polite">Loading\u2026</div>`;
    const content = modal.querySelector(".chat-debug-info");
    showDialog("compose-dialog");
    try {
      const info = await api("messaging/info", { owner, peer });
      if (model.active?.id !== owner || !modal.open || modal.querySelector(".chat-debug-info") !== content)
        return;
      const until = model.chatPreferences?.[peer]?.muted_until || 0;
      const entries = [
        ["Contact", peerName(peer)],
        ["LXMF address", info.address],
        ["Current route", info.path_known ? "Known" : "No known path"],
        ["Hop count", info.hops ?? "Unknown"],
        ["Interface", info.interface || "Unknown"],
        ["Next hop", info.next_hop || "Unknown"],
        [
          "Local messages",
          `${info.received} received \xB7 ${info.sent} sent \xB7 ${info.queued} queued`
        ],
        [
          "Notifications",
          !isMuted({ muted_until: until }) ? "On" : until === -1 ? "Muted indefinitely" : `Muted until ${new Date(until * 1e3).toLocaleString()}`
        ]
      ];
      if (message)
        entries.push(
          ["Message ID", message.id],
          ["Status", message.status],
          ["Time", new Date(message.timestamp * 1e3).toLocaleString()],
          ["Attachments", message.attachments?.length || 0]
        );
      content.innerHTML = `<dl>${entries.map(([label, value]) => `<dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd>`).join("")}</dl>`;
      content.insertAdjacentHTML(
        "beforeend",
        "<details><summary>Memory and caches</summary><div></div></details>"
      );
      const details = content.querySelector("details");
      details.ontoggle = () => {
        if (!details.open) return;
        details.ontoggle = null;
        showMemory(details.querySelector("div"), owner);
      };
    } catch (error) {
      if (model.active?.id === owner && modal.querySelector(".chat-debug-info") === content)
        content.textContent = error.message;
    }
  }
  async function showMemory(panel, owner) {
    panel.textContent = "Loading\u2026";
    try {
      const memory = await api("debug/memory", {});
      if (!panel.isConnected || model.active?.id !== owner) return;
      const cached = browserMemoryInfo();
      const mib = (bytes) => bytes == null ? "Unavailable" : `${(bytes / 1048576).toFixed(2)} MiB`;
      const stats = [
        ["Discovered destinations", memory.discovered],
        [
          "Site connections / active requests",
          `${memory.site_connections} / ${memory.active_bridge_requests}`
        ],
        [
          "Native links / browser jobs",
          `${memory.native_links} / ${memory.browser_jobs}`
        ],
        ["Receiver saved source", mib(memory.source_bytes)],
        ["Receiver download buffers", mib(memory.download_bytes)],
        ["Browser history pages", cached.pages],
        [
          "Browser source / image cache",
          `${mib(cached.sourceBytes)} / ${mib(cached.imageBytes)}`
        ],
        ["Receiver resident memory", mib(memory.receiver_rss)]
      ];
      panel.innerHTML = `<dl>${stats.map(([label, value]) => `<dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd>`).join("")}</dl>`;
    } catch (error) {
      if (panel.isConnected && model.active?.id === owner)
        panel.textContent = error.message;
    }
  }

  // ui/chat-scroll.js
  init_core();
  function setupChatScroll(box, refreshed, loadUnread) {
    const button = $("chat-jump");
    if (!button) return;
    const owner = model.active.id, peer = model.conversation;
    box.onscroll = () => updateChatScroll(box, refreshed);
    button.onclick = async () => {
      if (model.active?.id !== owner || model.conversation !== peer) return;
      const target = model.chatPreferences?.[peer]?.latest_unread;
      if (button.disabled) return;
      button.disabled = true;
      try {
        if (target && ![...box.children].some((item) => item.dataset.messageId === target) && loadUnread)
          await loadUnread(target);
        if (model.active?.id !== owner || model.conversation !== peer || $("chat-jump") !== button)
          return;
        const row = target && [...box.children].find((item) => item.dataset.messageId === target);
        if (row) row.scrollIntoView({ block: "end", behavior: "smooth" });
        else box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
      } catch (error) {
        if (model.active?.id === owner) showToast(error.message);
      } finally {
        button.disabled = false;
      }
    };
    updateChatScroll(box, refreshed);
  }
  function updateChatScroll(box, refreshed) {
    const button = $("chat-jump");
    if (!button || $("chat-messages") !== box) return;
    const preference = model.chatPreferences?.[model.conversation];
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 70;
    button.hidden = atBottom;
    button.textContent = preference?.unread ? `\u2193 ${preference.unread}` : "\u2193";
    button.setAttribute(
      "aria-label",
      preference?.unread ? `Jump to newest unread message (${preference.unread} unread)` : "Jump to latest message"
    );
    if (!atBottom || document.hidden || box.getClientRects && !box.getClientRects().length || model.tab !== "contacts" || !preference?.latest_unread || box.dataset.readPending)
      return;
    const id = preference.latest_unread;
    if (![...box.children].some((item) => item.dataset.messageId === id)) return;
    const owner = model.active.id, peer = model.conversation;
    box.dataset.readPending = id;
    api("messaging/read", { owner, peer, id }).then((result) => {
      if (model.active?.id !== owner) return;
      model.chatPreferences = result.preferences;
      refreshed();
    }).catch((error) => {
      if (model.active?.id === owner) showToast(error.message);
    }).finally(() => {
      delete box.dataset.readPending;
    });
  }

  // ui/messaging-ui.js
  init_saved_drafts();

  // ui/chat-search.js
  init_core();
  function chatSearch(owner, peer, load) {
    const bar = $("chat-search"), field = $("chat-search-text"), count = $("chat-search-count");
    let matches = [], index = -1, version = 0, timer3;
    let limited = false;
    const current = () => model.active?.id === owner && model.conversation === peer && $("chat-search") === bar;
    const buttons = [$("chat-search-prev"), $("chat-search-next")];
    function highlight() {
      const box = $("chat-messages");
      if (!current() || !box) return;
      const term = bar.hidden ? "" : field.value.trim();
      highlightRows(box, term, bar.hidden ? null : matches[index]?.id);
    }
    function status(text) {
      count.textContent = text;
      buttons.forEach((button) => button.disabled = !matches.length);
    }
    async function jump2(next) {
      if (!matches.length || !current()) return;
      index = (next + matches.length) % matches.length;
      const id = matches[index].id, request = version;
      status(`${index + 1} of ${matches.length}${limited ? "+" : ""}`);
      buttons.forEach((button) => button.disabled = true);
      try {
        await load(id);
        if (!current() || request !== version) return;
        highlight();
        [...$("chat-messages").children].find((row) => row.dataset.messageId === id)?.scrollIntoView({ block: "center" });
      } catch (error) {
        if (current() && request === version) status(error.message);
      } finally {
        if (current() && request === version)
          buttons.forEach((button) => button.disabled = !matches.length);
      }
    }
    field.oninput = () => {
      clearTimeout(timer3);
      const request = ++version, query = field.value.trim();
      matches = [];
      index = -1;
      highlight();
      status(query ? "Searching\u2026" : "");
      if (!query) return;
      timer3 = setTimeout(async () => {
        try {
          const result = await api("messaging/search", { owner, peer, query });
          if (!current() || request !== version) return;
          matches = result.matches;
          limited = result.limited;
          if (matches.length) jump2(0);
          else status("No matches");
        } catch (error) {
          if (current() && request === version) status(error.message);
        }
      }, 250);
    };
    buttons[0].onclick = () => jump2(index + 1);
    buttons[1].onclick = () => jump2(index - 1);
    const close = () => {
      clearTimeout(timer3);
      version++;
      bar.hidden = true;
      matches = [];
      index = -1;
      field.value = "";
      status("");
      highlight();
      $("message-body")?.focus();
    };
    $("chat-search-close").onclick = close;
    bindSearchKeys(field, buttons, close);
    status("");
    return {
      open() {
        bar.hidden = false;
        field.focus();
      },
      highlight
    };
  }
  function bindSearchKeys(field, buttons, close) {
    field.onkeydown = (event) => {
      if (event.isComposing) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "Enter") {
        event.preventDefault();
        const button = buttons[event.shiftKey ? 1 : 0];
        if (!button.disabled) button.onclick();
      }
    };
  }
  function highlightRows(box, term, selectedId) {
    for (const row of box.querySelectorAll("[data-message-id]")) {
      const text = row.querySelector(":scope > p");
      if (!text) continue;
      row.classList.toggle(
        "chat-search-current",
        row.dataset.messageId === selectedId
      );
      if (text.dataset.searchTerm === term || !term && !text.querySelector("mark"))
        continue;
      text.dataset.searchTerm = term;
      const content = text.textContent;
      text.replaceChildren();
      let offset = 0, position;
      const folded = content.toLocaleLowerCase(), query = term.toLocaleLowerCase();
      while (query && (position = folded.indexOf(query, offset)) !== -1) {
        text.append(document.createTextNode(content.slice(offset, position)));
        const mark = document.createElement("mark");
        mark.textContent = content.slice(position, position + term.length);
        text.append(mark);
        offset = position + term.length;
      }
      text.append(document.createTextNode(content.slice(offset)));
    }
  }

  // ui/conversation-actions.js
  init_core();
  function sortPinned(messages, pins = []) {
    const pinned = new Set(pins);
    return [...messages].sort(
      (a, b) => Number(pinned.has(b.peer)) - Number(pinned.has(a.peer))
    );
  }
  function forwardMessage(message, refreshed, openConversation2) {
    const owner = model.active.id;
    const modal = $("compose-dialog");
    const peers = [...new Set(model.messages.map((item) => item.peer))];
    modal.innerHTML = `<div class="dialog-top"><h2>Forward message</h2><button data-close aria-label="Close">\xD7</button></div>
    <blockquote class="message-quote"></blockquote><form id="forward-form">
    <label>Send to<input id="forward-peer" list="forward-contacts" required maxlength="32" placeholder="LXMF address" autocomplete="off"></label>
    <datalist id="forward-contacts">${peers.map((peer) => `<option value="${escapeHTML(peer)}">${escapeHTML(peerName(peer))}</option>`).join("")}</datalist>
    <p class="muted" id="forward-files"></p><p class="error" id="forward-error" role="alert"></p>
    <button class="primary" type="submit">Forward</button></form>`;
    modal.querySelector("blockquote").textContent = message.content || "Attachment";
    $("forward-files").textContent = (message.attachments || []).map((file) => file.name).join(", ");
    const form = $("forward-form");
    const errorLabel = $("forward-error");
    const current = () => model.active?.id === owner && modal.open && $("forward-form") === form;
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (!current()) return;
      const peer = $("forward-peer").value.trim().toLowerCase();
      const button = event.submitter || form.querySelector("button[type=submit]");
      if (button.disabled) return;
      const conversation = model.conversation;
      button.disabled = true;
      try {
        await api("messaging/forward", { owner, peer, id: message.id });
        if (!current()) return;
        modal.close();
        await refreshed();
        if (model.active?.id === owner && model.conversation === conversation && $("forward-form") === form)
          openConversation2(peer);
      } catch (error) {
        if (current()) errorLabel.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    showDialog("compose-dialog");
  }
  function pinButton(peer, refreshed) {
    const owner = model.active.id;
    const button = document.createElement("button");
    const update = () => {
      const pinned = (model.pinnedContacts || []).includes(peer);
      button.textContent = pinned ? "\u2605" : "\u2606";
      button.title = pinned ? "Unpin conversation" : "Pin conversation";
      button.setAttribute("aria-label", button.title);
      button.setAttribute("aria-pressed", String(pinned));
    };
    update();
    button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await api("messaging/pin", {
          owner,
          peer,
          pinned: !(model.pinnedContacts || []).includes(peer)
        });
        if (model.active?.id !== owner) return;
        model.pinnedContacts = result.pinned;
        update();
        refreshed();
      } catch (error) {
        showToast(error.message);
      } finally {
        button.disabled = false;
      }
    };
    return button;
  }
  function reactToMessage(message, refreshed) {
    const owner = model.active.id;
    const modal = $("compose-dialog");
    modal.innerHTML = `<div class="dialog-top"><h2>React to message</h2><button data-close aria-label="Close">\xD7</button></div>
    <div class="reaction-choices"></div><p class="error" role="alert"></p>`;
    const choices = modal.querySelector(".reaction-choices");
    const errorLabel = modal.querySelector(".error");
    const current = () => model.active?.id === owner && modal.open && modal.querySelector(".reaction-choices") === choices;
    for (const emoji of ["\u{1F44D}", "\u2764\uFE0F", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}", ""]) {
      const button = document.createElement("button");
      button.textContent = emoji || "Remove reaction";
      button.setAttribute(
        "aria-label",
        emoji ? `React ${emoji}` : "Remove reaction"
      );
      button.onclick = async () => {
        if (!current()) return;
        const controls = [...choices.querySelectorAll("button")];
        controls.forEach((control) => control.disabled = true);
        try {
          await api("messaging/react", {
            owner,
            peer: message.peer,
            id: message.id,
            content: emoji
          });
          if (!current()) return;
          modal.close();
          await refreshed();
        } catch (error) {
          if (current()) errorLabel.textContent = error.message;
        } finally {
          controls.forEach((control) => control.disabled = false);
        }
      };
      choices.append(button);
    }
    showDialog("compose-dialog");
  }
  function reactionChips(message) {
    const box = document.createElement("div");
    box.className = "message-reactions";
    for (const reaction of message.reactions || []) {
      const chip = document.createElement("span");
      chip.className = reaction.author === "self" ? "reaction-own" : "";
      chip.textContent = reaction.content;
      chip.title = reaction.author === "self" ? "You" : peerName(message.peer);
      box.append(chip);
    }
    return box;
  }
  function actionMenuPlacement(anchor, bounds, size) {
    const above = Math.max(0, anchor.top - bounds.top - 8);
    const below = Math.max(0, bounds.bottom - anchor.bottom - 8);
    const opensBelow = above < size.height && below > above;
    const width = Math.min(
      size.width,
      Math.max(0, bounds.right - bounds.left - 16)
    );
    const left = Math.max(
      bounds.left + 8,
      Math.min(anchor.right - width, bounds.right - width - 8)
    );
    return {
      below: opensBelow,
      maxHeight: opensBelow ? below : above,
      width,
      right: anchor.right - left - width
    };
  }
  function messageActions(message, actions2) {
    const menu = document.createElement("details");
    menu.className = "message-actions";
    const toggle = document.createElement("summary");
    toggle.textContent = "\u22EF";
    toggle.setAttribute(
      "aria-label",
      message.id ? "Message actions" : "Conversation actions"
    );
    const choices = document.createElement("div");
    for (const [label, action] of Object.entries(actions2)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = label === "Reply" && !/^[a-f0-9]{64}$/i.test(message.id);
      button.onclick = () => {
        menu.open = false;
        action();
      };
      choices.append(button);
    }
    let scroller;
    const closeOnScroll = () => {
      menu.open = false;
    };
    menu.addEventListener("toggle", () => {
      scroller?.removeEventListener("scroll", closeOnScroll);
      if (!menu.open) return;
      for (const other of document.querySelectorAll(".message-actions[open]")) {
        if (other !== menu) other.open = false;
      }
      scroller = menu.closest(".chat-messages");
      if (!scroller) return;
      const bounds = scroller.getBoundingClientRect();
      const placement = actionMenuPlacement(
        toggle.getBoundingClientRect(),
        bounds,
        {
          width: 164,
          height: choices.scrollHeight
        }
      );
      menu.classList.toggle("menu-below", placement.below);
      choices.style.maxHeight = `${placement.maxHeight}px`;
      choices.style.minWidth = `${placement.width}px`;
      choices.style.width = `${placement.width}px`;
      choices.style.right = `${placement.right}px`;
      scroller.addEventListener("scroll", closeOnScroll, { passive: true });
    });
    menu.append(toggle, choices);
    return menu;
  }
  function deleteHistory(peer, message, deleted) {
    const owner = model.active.id;
    const modal = $("compose-dialog");
    modal.innerHTML = `<div class="dialog-top"><h2>Delete ${message ? "message" : "chat"}?</h2><button data-close aria-label="Close">\xD7</button></div>
    <p>This removes ${message ? "the message" : "this chat"} and its attachments from this identity. Pending sends are stopped. The other person keeps their copy.</p>
    <p class="error" role="alert"></p><div class="dialog-actions"><button id="delete-cancel">Cancel</button><button id="delete-confirm" class="danger">Delete</button></div>`;
    const button = $("delete-confirm");
    const current = () => model.active?.id === owner && modal.open && $("delete-confirm") === button;
    $("delete-cancel").onclick = () => modal.close();
    button.onclick = async () => {
      if (!current() || button.disabled) return;
      button.disabled = true;
      try {
        await api(message ? "messaging/delete" : "messaging/delete-chat", {
          owner,
          peer,
          ...message ? { id: message.id } : {}
        });
        if (!current()) return;
        modal.close();
        await deleted(owner);
      } catch (error) {
        if (current()) modal.querySelector(".error").textContent = error.message;
      } finally {
        button.disabled = false;
      }
    };
    showDialog("compose-dialog");
  }
  async function copyMessage(message) {
    try {
      await navigator.clipboard.writeText(message.content || "");
      showToast("Message copied");
    } catch {
      showToast("Could not copy the message");
    }
  }
  function sendOnEnter(event, form) {
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.keyCode === 229)
      return;
    event.preventDefault();
    if (event.repeat || form.hidden || form.querySelector("button[type=submit], #send-message")?.disabled)
      return;
    form.requestSubmit();
  }

  // ui/messaging-ui.js
  init_activity();

  // ui/conversation-search.js
  function conversationMatches(messages, query, nameOf, draftPeer = null, savedMatches = []) {
    const term = query.trim().toLocaleLowerCase();
    const latest2 = /* @__PURE__ */ new Map();
    const matches = /* @__PURE__ */ new Map();
    for (const message of messages) {
      latest2.set(message.peer, message);
      if (term && (message.content || "").toLocaleLowerCase().includes(term))
        matches.set(message.peer, message);
    }
    if (draftPeer && !latest2.has(draftPeer))
      latest2.set(draftPeer, {
        peer: draftPeer,
        content: "New conversation",
        timestamp: Date.now() / 1e3
      });
    if (!term)
      return [...latest2.values()].sort((a, b) => b.timestamp - a.timestamp);
    for (const [peer, message] of latest2) {
      if (`${peer} ${nameOf(peer)}`.toLocaleLowerCase().includes(term))
        matches.set(peer, message);
    }
    for (const message of savedMatches) matches.set(message.peer, message);
    return [...matches.values()].sort((a, b) => b.timestamp - a.timestamp);
  }

  // ui/delivery-status.js
  function deliveryStatus(status) {
    return {
      queued: {
        mark: "\u25F7",
        tone: "pending",
        label: "Queued \u2014 waiting for a route"
      },
      sending: { mark: "\u2191", tone: "pending", label: "Sending" },
      stored_on_relays: {
        mark: "\u2713",
        tone: "relay",
        label: "Stored on relays. Waiting for delivery."
      },
      delivered: {
        mark: "\u2713\u2713",
        tone: "delivered",
        label: "Delivered to the recipient\u2019s device"
      },
      cancelled: { mark: "\u2298", tone: "pending", label: "Retries stopped" },
      interrupted: {
        mark: "!",
        tone: "relay",
        label: "Delivery interrupted"
      },
      failed: { mark: "!", tone: "failed", label: "Delivery failed" }
    }[status] || { mark: "", tone: "pending", label: status || "" };
  }

  // ui/messaging-ui.js
  init_core();

  // ui/opus-audio.js
  function oggCRC(bytes) {
    let crc = 0;
    for (const byte of bytes) {
      crc ^= byte << 24;
      for (let bit = 0; bit < 8; bit++)
        crc = crc << 1 ^ (crc & 2147483648 ? 79764919 : 0);
    }
    return crc >>> 0;
  }
  function opusOgg(header, packets, samples, serial = crypto.getRandomValues(new Uint32Array(1))[0]) {
    if (new TextDecoder().decode(header.slice(0, 8)) !== "OpusHead" || header.length < 19 || !packets.length)
      throw new Error("The browser did not produce Opus audio.");
    const preSkip = new DataView(header.buffer, header.byteOffset).getUint16(
      10,
      true
    );
    const tags = new Uint8Array(22);
    tags.set(new TextEncoder().encode("OpusTags"));
    new DataView(tags.buffer).setUint32(8, 6, true);
    tags.set(new TextEncoder().encode("ciXnet"), 12);
    let sequence = 0;
    function page(packet, flags, granule) {
      const segments = Math.floor(packet.length / 255) + 1;
      if (segments > 255) throw new Error("Audio packet is too large.");
      const bytes = new Uint8Array(27 + segments + packet.length);
      bytes.set(new TextEncoder().encode("OggS"));
      bytes[5] = flags;
      const view = new DataView(bytes.buffer);
      view.setBigUint64(6, BigInt(granule), true);
      view.setUint32(14, serial, true);
      view.setUint32(18, sequence++, true);
      bytes[26] = segments;
      bytes.fill(255, 27, 27 + segments - 1);
      bytes[26 + segments] = packet.length % 255;
      bytes.set(packet, 27 + segments);
      view.setUint32(22, oggCRC(bytes), true);
      return bytes;
    }
    const pages = [page(header, 2, 0), page(tags, 0, 0)];
    let elapsed = 0;
    for (let index = 0; index < packets.length; index++) {
      const packet = packets[index];
      elapsed += packet.samples;
      const last = index === packets.length - 1;
      if (last && elapsed < samples + preSkip)
        throw new Error("Audio encoding ended early.");
      pages.push(
        page(packet.bytes, last ? 4 : 0, last ? samples + preSkip : elapsed)
      );
    }
    return new Blob(pages, { type: "audio/ogg" });
  }
  async function recordingToOgg(blob) {
    const prefix = new Uint8Array(await blob.slice(0, 256).arrayBuffer());
    if (new TextDecoder().decode(prefix.slice(0, 4)) === "OggS" && new TextDecoder().decode(prefix).includes("OpusHead"))
      return blob;
    if (!globalThis.AudioEncoder || !globalThis.AudioData)
      throw new Error(
        "Voice recording needs a browser with Opus encoding support."
      );
    const pcm = await monoSamples(blob);
    return encodeOpus(pcm);
  }
  async function monoSamples(blob) {
    const context = new AudioContext();
    let decoded;
    try {
      decoded = await context.decodeAudioData(await blob.arrayBuffer());
    } finally {
      await context.close();
    }
    const frames = Math.ceil(decoded.duration * 48e3);
    if (!frames || frames > 61 * 48e3)
      throw new Error("Record a voice message up to 60 seconds long.");
    const offline = new OfflineAudioContext(1, frames, 48e3);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  }
  async function encodeOpus(pcm) {
    const config = {
      codec: "opus",
      sampleRate: 48e3,
      numberOfChannels: 1,
      bitrate: 16e3,
      opus: { format: "opus", frameDuration: 2e4 }
    };
    if (!(await AudioEncoder.isConfigSupported(config)).supported)
      throw new Error("This browser cannot encode Opus voice notes.");
    let header, failure;
    const packets = [];
    const encoder = new AudioEncoder({
      output(chunk, metadata) {
        if (metadata?.decoderConfig?.description)
          header = new Uint8Array(metadata.decoderConfig.description).slice();
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        packets.push({
          bytes,
          samples: Math.round((chunk.duration || 2e4) * 48e3 / 1e6)
        });
      },
      error(error) {
        failure = error;
      }
    });
    try {
      encoder.configure(config);
      for (let offset = 0; offset < pcm.length; offset += 960) {
        const frame = new Float32Array(960);
        frame.set(pcm.subarray(offset, offset + 960));
        const data = new AudioData({
          format: "f32",
          sampleRate: 48e3,
          numberOfFrames: 960,
          numberOfChannels: 1,
          timestamp: Math.round(offset * 1e6 / 48e3),
          data: frame
        });
        try {
          encoder.encode(data);
        } finally {
          data.close();
        }
        if (encoder.encodeQueueSize > 20) await encoder.flush();
      }
      await encoder.flush();
      if (failure) throw failure;
      if (!header) throw new Error("The browser omitted the Opus header.");
      return opusOgg(header, packets, pcm.length);
    } finally {
      if (encoder.state !== "closed") encoder.close();
    }
  }

  // ui/audio-ui.js
  var activeDialog2;
  function stopVoiceCapture() {
    activeDialog2?.close();
  }
  function recordingPreview(dialog2, onRecording, isClosed) {
    const status = dialog2.querySelector("[role=status]");
    const start2 = dialog2.querySelector(".record-start");
    const use = dialog2.querySelector(".record-use");
    const player = dialog2.querySelector("audio");
    let recording, previewURL;
    function reset() {
      use.hidden = true;
      recording = null;
      player.pause();
      player.hidden = true;
      if (previewURL) {
        URL.revokeObjectURL(previewURL);
        previewURL = null;
      }
      player.removeAttribute("src");
    }
    async function preview(failed, captured) {
      if (isClosed()) return;
      status.textContent = "Preparing recording\u2026";
      try {
        if (failed) throw new Error("Recording failed. Please try again.");
        if (!captured.size)
          throw new Error("No audio was recorded. Please try again.");
        const blob = await recordingToOgg(captured);
        if (isClosed()) return;
        recording = new File([blob], "voice.opus", { type: "audio/ogg" });
        previewURL = URL.createObjectURL(blob);
        player.src = previewURL;
        player.onerror = () => {
          status.textContent = "This device could not play the recording preview.";
        };
        player.hidden = false;
        use.hidden = false;
        status.textContent = "Listen, then attach or record again.";
      } catch (error) {
        if (!isClosed()) status.textContent = error.message;
      } finally {
        start2.disabled = false;
        start2.textContent = "Record again";
      }
    }
    use.onclick = () => {
      if (recording) {
        const file = recording;
        dialog2.close();
        onRecording(file);
      }
    };
    return { reset, preview };
  }
  function openVoiceRecorder(onRecording) {
    stopVoiceCapture();
    const dialog2 = document.createElement("dialog");
    activeDialog2 = dialog2;
    dialog2.className = "camera-dialog";
    dialog2.innerHTML = `<div class="dialog-top"><h2>Voice message</h2><button type="button" aria-label="Close recorder">\xD7</button></div>
    <p role="status">Record up to 60 seconds, then listen before attaching.</p>
    <audio controls hidden aria-label="Recording preview"></audio>
    <div class="camera-actions"><button type="button" class="primary record-start">Record</button><button type="button" class="record-stop" hidden>Stop</button><button type="button" class="primary record-use" hidden>Attach recording</button></div>`;
    const status = dialog2.querySelector("[role=status]");
    const start2 = dialog2.querySelector(".record-start");
    const stop = dialog2.querySelector(".record-stop");
    let stream2, recorder, timer3, limit, closed = false;
    const review = recordingPreview(dialog2, onRecording, () => closed);
    function releaseMicrophone() {
      clearInterval(timer3);
      clearTimeout(limit);
      stream2?.getTracks().forEach((track) => track.stop());
      stream2 = null;
    }
    function finish() {
      if (recorder?.state === "recording") recorder.stop();
      releaseMicrophone();
      stop.hidden = true;
    }
    const onHidden = () => {
      if (document.hidden) finish();
    };
    dialog2.querySelector('[aria-label="Close recorder"]').onclick = () => dialog2.close();
    dialog2.onclose = () => {
      closed = true;
      finish();
      review.reset();
      document.removeEventListener("visibilitychange", onHidden);
      if (activeDialog2 === dialog2) activeDialog2 = null;
      dialog2.remove();
    };
    start2.onclick = async () => {
      start2.disabled = true;
      review.reset();
      try {
        const mimeType = recordingFormat();
        status.textContent = "Waiting for microphone permission\u2026";
        stream2 = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true },
          video: false
        });
        if (closed || document.hidden) {
          releaseMicrophone();
          if (!closed) {
            start2.disabled = false;
            status.textContent = "Return to the app and tap Record to start.";
          }
          return;
        }
        recorder = createRecorder(
          stream2,
          mimeType,
          (failed, captured) => {
            releaseMicrophone();
            return review.preview(failed, captured);
          },
          () => {
            finish();
            if (!closed)
              status.textContent = "Recording failed. Please try again.";
          }
        );
        const began = Date.now();
        status.textContent = "Recording \xB7 0s / 60s";
        timer3 = setInterval(() => {
          status.textContent = `Recording \xB7 ${Math.floor((Date.now() - began) / 1e3)}s / 60s`;
        }, 1e3);
        limit = setTimeout(finish, 6e4);
        stop.hidden = false;
        recorder.start();
      } catch (error) {
        releaseMicrophone();
        stop.hidden = true;
        if (!closed) {
          start2.disabled = false;
          status.textContent = error.message;
        }
      }
    };
    stop.onclick = finish;
    document.addEventListener("visibilitychange", onHidden);
    document.body.append(dialog2);
    dialog2.showModal();
  }
  function recordingFormat() {
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder)
      throw new Error("Microphone recording is unavailable in this browser.");
    const mimeType = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus"].find(
      (type) => MediaRecorder.isTypeSupported(type)
    );
    if (!mimeType || !mimeType.startsWith("audio/ogg") && !globalThis.AudioEncoder)
      throw new Error("This browser cannot record LXMF Opus voice notes.");
    return mimeType;
  }
  function createRecorder(stream2, mimeType, onStop, finish) {
    const parts = [];
    let failed = false;
    const recorder = new MediaRecorder(stream2, {
      mimeType,
      audioBitsPerSecond: 16e3
    });
    recorder.ondataavailable = (event) => {
      if (event.data.size) parts.push(event.data);
    };
    recorder.onstop = () => onStop(failed, new Blob(parts, { type: mimeType }));
    recorder.onerror = () => {
      failed = true;
      finish();
    };
    return recorder;
  }

  // ui/camera-ui.js
  function stopCamera(stream2) {
    stream2?.getTracks().forEach((track) => track.stop());
  }
  function cameraPreview(dialog2, video, direction, shutter, status) {
    let stream2 = null;
    let attempt = 0;
    function stop() {
      attempt++;
      stopCamera(stream2);
      stream2 = null;
      video.srcObject = null;
    }
    async function start2() {
      const currentAttempt = ++attempt;
      stopCamera(stream2);
      shutter.disabled = true;
      status.textContent = "Starting camera\u2026";
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error("Camera capture is unavailable in this browser.");
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: direction.value } },
          audio: false
        });
        if (!dialog2.open || currentAttempt !== attempt) {
          stopCamera(opened);
          return;
        }
        stream2 = opened;
        video.srcObject = stream2;
        await video.play();
        if (!dialog2.open || currentAttempt !== attempt) return;
        shutter.disabled = false;
        status.textContent = "Camera ready.";
      } catch (error) {
        if (dialog2.open && currentAttempt === attempt) {
          stopCamera(stream2);
          status.textContent = "Camera unavailable or permission declined. You can use the camera/file picker instead.";
        }
      }
    }
    return {
      start: start2,
      stop,
      get attempt() {
        return attempt;
      }
    };
  }
  async function openCamera(onPhoto, onPicker) {
    const dialog2 = document.createElement("dialog");
    dialog2.className = "camera-dialog";
    dialog2.innerHTML = `<div class="dialog-top"><h2>Take a photo</h2><button type="button" aria-label="Close camera">\xD7</button></div>
    <video autoplay muted playsinline aria-label="Camera preview"></video>
    <img class="camera-review" alt="Captured photo" hidden style="max-width:100%;max-height:55vh;object-fit:contain">
    <p class="camera-status" role="status">Starting camera\u2026</p>
    <div class="camera-actions"><select aria-label="Camera direction"><option value="user">Front camera \xB7 selfie</option><option value="environment">Rear camera</option></select>
    <button type="button" class="primary camera-shutter" disabled>Take photo</button>
    <button type="button" class="camera-retake" hidden>Retake</button><button type="button" class="primary camera-use" hidden>Use photo</button>
    <button type="button" class="camera-picker">Use camera/file picker</button></div>`;
    const video = dialog2.querySelector("video");
    const status = dialog2.querySelector(".camera-status");
    const shutter = dialog2.querySelector(".camera-shutter");
    const direction = dialog2.querySelector("select");
    const review = dialog2.querySelector(".camera-review");
    const retake = dialog2.querySelector(".camera-retake");
    const use = dialog2.querySelector(".camera-use");
    let captured = null;
    let previewURL = null;
    const camera = cameraPreview(dialog2, video, direction, shutter, status);
    dialog2.querySelector('[aria-label="Close camera"]').onclick = () => dialog2.close();
    dialog2.onclose = () => {
      camera.stop();
      if (previewURL) URL.revokeObjectURL(previewURL);
      dialog2.remove();
    };
    dialog2.querySelector(".camera-picker").onclick = () => {
      dialog2.close();
      onPicker();
    };
    direction.onchange = camera.start;
    shutter.onclick = async () => {
      const currentAttempt = camera.attempt;
      shutter.disabled = true;
      try {
        const file = await capturePhoto(video);
        if (!dialog2.open || currentAttempt !== camera.attempt) return;
        previewURL = URL.createObjectURL(file);
        captured = file;
        camera.stop();
        video.hidden = shutter.hidden = direction.hidden = true;
        review.src = previewURL;
        review.hidden = retake.hidden = use.hidden = false;
        status.textContent = "Choose Use photo to attach it to your draft.";
      } catch (error) {
        if (dialog2.open && currentAttempt === camera.attempt) {
          status.textContent = error.message;
          shutter.disabled = false;
        }
      }
    };
    retake.onclick = () => {
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = null;
      captured = null;
      review.removeAttribute("src");
      review.hidden = retake.hidden = use.hidden = true;
      video.hidden = shutter.hidden = direction.hidden = false;
      camera.start();
    };
    use.onclick = () => {
      const file = captured;
      if (!file) return;
      dialog2.close();
      onPhoto(file);
    };
    document.body.append(dialog2);
    dialog2.showModal();
    await camera.start();
  }
  async function capturePhoto(video) {
    if (!video.videoWidth || !video.videoHeight)
      throw new Error("The camera is not ready yet.");
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    const blob = await new Promise(
      (resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92)
    );
    if (!blob) throw new Error("Could not capture the photo.");
    return new File(
      [blob],
      `photo-${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-")}.jpg`,
      { type: "image/jpeg" }
    );
  }

  // ui/messaging-ui.js
  var onBack;
  var listSignature = "";
  var textDrafts = savedDrafts();
  var selectedFiles = [];
  var replyTo = null;
  var searchTimer;
  var searchVersion = 0;
  var searchState = { key: "", matches: [] };
  var searchContext = null;
  var contextVersion = 0;
  var conversationSearch = null;
  var recentMessages = [];
  var historyRequest = 0;
  var appliedHistory = 0;
  function scheduleSearch(query) {
    const owner = model.active?.id;
    const key2 = `${owner}:${query}:${model.messages.length}:${model.messages[model.messages.length - 1]?.id}`;
    if (searchState.key === key2) return;
    clearTimeout(searchTimer);
    const version = ++searchVersion;
    searchState = { key: key2, matches: [] };
    if (!query || !owner) return;
    searchTimer = setTimeout(async () => {
      try {
        const result = await api("messaging/search", { owner, query });
        if (version !== searchVersion || model.active?.id !== owner || model.tab !== "contacts" || $("search").value.trim().toLocaleLowerCase() !== query)
          return;
        searchState.matches = result.matches;
        renderConversations();
      } catch (error) {
        if (version === searchVersion && model.active?.id === owner)
          showToast(error.message);
      }
    }, 250);
  }
  async function openSearchResult(message) {
    const owner = model.active?.id;
    const version = ++contextVersion;
    const query = $("search").value;
    try {
      const result = await api("messaging/history", {
        owner,
        around: message.id
      });
      if (model.active?.id !== owner || version !== contextVersion || $("search").value !== query || model.tab !== "contacts")
        return;
      openConversation(message.peer, {
        messages: result.messages,
        focusId: message.id
      });
    } catch (error) {
      if (model.active?.id === owner) showToast(error.message);
    }
  }
  function closeAttachmentMenu() {
    if ($("attachment-menu")) $("attachment-menu").hidden = true;
    $("attach-open")?.setAttribute("aria-expanded", "false");
  }
  function initMessaging(callbacks) {
    onBack = callbacks.onBack;
    $("compose").onclick = showCompose;
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".attachment-controls")) closeAttachmentMenu();
      if (!event.target.closest(".message-actions"))
        document.querySelectorAll(".message-actions[open]").forEach((menu) => menu.open = false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && $("attachment-menu") && !$("attachment-menu").hidden) {
        closeAttachmentMenu();
        $("attach-open").focus();
      }
    });
  }
  async function activateMessaging(profile) {
    const result = await api("messaging/activate", { owner: profile.id });
    if (model.active?.id === profile.id) model.ownAddress = result.address;
  }
  async function refreshHistory() {
    const owner = model.active?.id;
    if (!owner) return;
    const request = ++historyRequest;
    const result = await api("messaging/history", { owner });
    if (model.active?.id !== owner || request <= appliedHistory) return;
    appliedHistory = request;
    recentMessages = result.messages;
    if (searchContext?.owner === owner && searchContext.peer === model.conversation) {
      const combined = new Map(
        [...searchContext.messages, ...result.messages].map((message) => [
          message.id,
          message
        ])
      );
      model.messages = [...combined.values()].sort(
        (a, b) => a.timestamp - b.timestamp
      );
    } else {
      searchContext = null;
      model.messages = result.messages;
    }
    const sync = result.propagation;
    if (sync && $("propagation-status") && $("settings-dialog").open) {
      const label = sync.state === 0 ? "Idle" : sync.state === 7 ? "Mailbox check complete" : sync.state >= 240 ? "Relay unavailable or access denied; will retry" : "Checking relay mailbox";
      $("propagation-status").textContent = label + (sync.state > 0 && sync.state < 7 ? ` \xB7 ${Math.round(sync.progress * 100)}%` : "");
    }
    model.pinnedContacts = result.pinned || [];
    model.chatPreferences = result.preferences || {};
    showContactUnread();
    model.blockedContacts = result.blocked || [];
    model.appearances = result.appearances || {};
    model.peerNames = result.names || {};
  }
  function peerAvatar(peer) {
    return iconMarkup(
      model.appearances[peer] || { icon: "account", color: "green" }
    );
  }
  function renderConversations() {
    showContactUnread();
    if (model.tab !== "contacts") return;
    const query = $("search").value.trim().toLocaleLowerCase();
    scheduleSearch(query);
    const latestMessages = conversationMatches(
      model.messages,
      query,
      peerName,
      model.draftPeer,
      searchState.matches
    );
    for (const peer of model.pinnedContacts || []) {
      if (!latestMessages.some((message) => message.peer === peer) && (!query || peerName(peer).toLocaleLowerCase().includes(query)))
        latestMessages.push({ peer, content: "", timestamp: 0 });
    }
    const rows = sortPinned(latestMessages, model.pinnedContacts).map(
      (message) => ({
        message,
        name: peerName(message.peer),
        avatar: peerAvatar(message.peer),
        pinned: (model.pinnedContacts || []).includes(message.peer),
        date: conversationTime(message.timestamp),
        preference: model.chatPreferences?.[message.peer] || {},
        muted: isMuted(model.chatPreferences?.[message.peer])
      })
    );
    const signature2 = JSON.stringify([
      rows.map(({ message, name, avatar, pinned, date, preference, muted }) => [
        message.id,
        message.peer,
        message.content,
        message.timestamp,
        message.attachments?.length,
        name,
        avatar,
        pinned,
        date,
        preference.color,
        preference.unread,
        muted
      ]),
      model.conversation,
      model.ownAddress,
      query
    ]);
    const list = $("list-content");
    if (signature2 === listSignature && list.firstElementChild?.dataset.conversationList)
      return;
    listSignature = signature2;
    const scrollTop = list.scrollTop;
    $("list-content").replaceChildren();
    if (!latestMessages.length) {
      $("list-content").innerHTML = `<div class="list-empty">
      <strong>${query ? "No matches" : "Your conversations start here"}</strong>
      Use \uFF0B to enter an LXMF address.
      ${model.ownAddress ? `<p>Your messaging address:</p><p class="address-text">${escapeHTML(model.ownAddress)}</p>` : ""}
    </div>`;
    }
    for (const row of rows) list.append(conversationButton(row, query));
    if ($("list-content").firstElementChild)
      $("list-content").firstElementChild.dataset.conversationList = "true";
    list.scrollTop = scrollTop;
  }
  function conversationButton({ message, name, avatar, pinned, date, preference, muted }, query) {
    const button = document.createElement("button");
    button.className = `conversation-item${message.peer === model.conversation ? " selected" : ""}`;
    button.title = name;
    applyChatColor(button, preference.color);
    const timestamp = new Date(message.timestamp * 1e3);
    const time = date ? `<time datetime="${timestamp.toISOString()}" title="${escapeHTML(timestamp.toLocaleString())}">${escapeHTML(date)}</time>` : "";
    button.innerHTML = `<span class="avatar">${avatar}</span>
      <span class="conversation-label"><span class="conversation-heading"><strong>${pinned ? "\u2605 " : ""}${escapeHTML(name)}</strong>${muted ? `<span class="chat-muted" title="Notifications muted" aria-label="Notifications muted">\u{1F515}</span>` : ""}${preference.unread ? `<span class="chat-unread" aria-label="${preference.unread} unread messages">${preference.unread}</span>` : ""}${time}</span>
      <small>${escapeHTML(message.content || (message.attachments?.length ? `${message.attachments.length} attachment(s)` : ""))}</small></span>`;
    button.onclick = () => message.id && (query || (model.pinnedContacts || []).includes(message.peer)) ? openSearchResult(message) : openConversation(message.peer);
    return button;
  }
  function openConversation(peer, context = null) {
    if (!context && model.conversation === peer && $("send-form")) {
      document.querySelector(".app-body").classList.add("mobile-content");
      return;
    }
    contextVersion++;
    searchContext = context ? { ...context, owner: model.active.id, peer, focusPending: true } : null;
    if (context) {
      const combined = new Map(
        [...context.messages, ...recentMessages].map((message) => [
          message.id,
          message
        ])
      );
      model.messages = [...combined.values()].sort(
        (a, b) => a.timestamp - b.timestamp
      );
    }
    selectedFiles = [];
    replyTo = null;
    stopVoiceCapture();
    clearAttachmentPreviews();
    model.conversation = peer;
    model.draftPeer = peer;
    document.querySelector(".app-body").classList.add("mobile-content");
    renderChatForm(peer);
    bindChatActions(peer);
    setupChatScroll($("chat-messages"), renderConversations, loadUnreadMessage);
    conversationSearch = chatSearch(model.active.id, peer, loadUnreadMessage);
    $("send-form").onsubmit = sendMessage;
    textDrafts.select(JSON.stringify([model.active.id, peer]), $("message-body"));
    $("message-body").oninput = () => {
      const field = $("message-body");
      field.style.height = "auto";
      field.style.height = `${Math.min(160, Math.max(44, field.scrollHeight + 2))}px`;
    };
    $("message-body").oninput();
    $("message-body").onkeydown = (event) => sendOnEnter(event, $("send-form"));
    bindFilePickers();
    bindRecorder(peer);
    bindCamera(peer);
    renderMessages();
    renderConversations();
  }
  function renderChatForm(peer) {
    $("detail").innerHTML = `<header class="chat-header">
    <button id="chat-back" aria-label="Back to contacts">\u2190</button>
    <button id="chat-contact" class="chat-contact" title="View contact announce" aria-label="View contact announce"><span id="chat-peer-avatar" class="avatar">${peerAvatar(peer)}</span>
    <div><strong id="chat-peer-name">${escapeHTML(peerName(peer))}</strong>
    <small id="chat-peer-status">${escapeHTML(peer)} \xB7 Encrypted LXMF</small></div>
    </button>
    </header><div id="chat-search" class="chat-search" role="search" hidden><input id="chat-search-text" type="search" maxlength="256" placeholder="Search this conversation" aria-label="Search this conversation"><span id="chat-search-count" role="status"></span><button id="chat-search-prev" aria-label="Previous match" title="Previous match">\u2191</button><button id="chat-search-next" aria-label="Next match" title="Next match">\u2193</button><button id="chat-search-close" aria-label="Close search">\xD7</button></div><div class="chat-history"><div id="chat-messages" class="chat-messages"></div><button type="button" id="chat-jump" class="chat-jump" aria-label="Jump to latest message" hidden>\u2193</button></div>
    <form id="send-form" class="send-form"><div id="selected-files"></div><div id="reply-preview" class="reply-preview" hidden></div><div class="composer-input"><textarea id="message-body" rows="1"
      placeholder="Message" aria-label="Message"></textarea>
      <div class="composer-actions"><div class="attachment-controls">
      <button type="button" id="attach-open" aria-label="Add attachment" aria-expanded="false" aria-controls="attachment-menu" title="Attach">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path transform="rotate(35 12 12)" d="M8 9v8a4 4 0 0 0 8 0V7a3 3 0 0 0-6 0v10a1 1 0 0 0 2 0V8"/></svg></button>
      <div id="attachment-menu" class="attachment-menu" hidden><button type="button" id="attach-file">File</button><button type="button" id="attach-image">Image</button><button type="button" id="take-photo">Take photo</button><button type="button" id="record-audio">Voice message</button><small>Up to 8 files \xB7 8 MiB total</small></div>
      <input type="file" id="file-picker" multiple hidden><input type="file" id="image-picker" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden>
      <input type="file" id="camera-picker" accept="image/*" capture="user" hidden>
      </div><button class="primary" id="send-message" aria-label="Send message" title="Send message"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5m-7 7 7-7 7 7"/></svg></button></div></div>
      <p id="send-error" role="alert" class="error"></p></form>`;
  }
  function bindChatActions(peer) {
    $("send-form").hidden = (model.blockedContacts || []).includes(peer);
    $("chat-contact").onclick = () => document.dispatchEvent(
      new CustomEvent("cixnet-open-contact", { detail: peer })
    );
    $("chat-back").onclick = onBack;
    const chatChanged = () => {
      refreshChatAppearance();
      renderConversations();
    };
    document.querySelector(".chat-header").append(
      pinButton(peer, renderConversations),
      messageActions(
        {},
        {
          Search: () => conversationSearch.open(),
          Info: () => chatInfo(peer),
          Mute: () => muteChat(peer, chatChanged),
          "Chat color": () => colorChat(peer, chatChanged),
          "Delete chat": () => deleteHistory(peer, null, async (owner) => {
            textDrafts.remove(JSON.stringify([owner, peer]));
            searchVersion++;
            searchState = { key: "", matches: [] };
            searchContext = null;
            if (model.conversation === peer) {
              selectedFiles = [];
              replyTo = null;
              stopVoiceCapture();
              clearAttachmentPreviews();
              model.conversation = null;
              if (model.draftPeer?.peer === peer || model.draftPeer === peer)
                model.draftPeer = null;
              onBack();
            }
            await refreshHistory();
            renderConversations();
          })
        }
      )
    );
  }
  function bindFilePickers() {
    $("attach-open").onclick = () => {
      const menu = $("attachment-menu");
      menu.hidden = !menu.hidden;
      $("attach-open").setAttribute("aria-expanded", String(!menu.hidden));
      if (!menu.hidden) $("attach-file").focus();
    };
    $("attach-file").onclick = () => {
      closeAttachmentMenu();
      $("file-picker").click();
    };
    $("attach-image").onclick = () => {
      closeAttachmentMenu();
      $("image-picker").click();
    };
    for (const [id, image] of [
      ["file-picker", false],
      ["image-picker", true]
    ]) {
      $(id).onchange = () => {
        const added = [...$(id).files].map((file) => ({
          file,
          original: file,
          image,
          sizeChoice: "original"
        }));
        try {
          if (selectedFiles.length + added.length > 8)
            throw new Error("Choose at most 8 attachments.");
          selectedFiles.push(...added);
          renderSelectedFiles();
          $("send-error").textContent = "";
        } catch (error) {
          $("send-error").textContent = error.message;
        }
        $(id).value = "";
      };
    }
  }
  function bindRecorder(peer) {
    $("record-audio").onclick = () => {
      closeAttachmentMenu();
      const owner = model.active.id;
      openVoiceRecorder((file) => {
        if (model.active?.id !== owner || model.conversation !== peer) return;
        try {
          validateSelection([...selectedFiles.map((item) => item.file), file]);
          if (selectedFiles.some((item) => item.audio != null))
            throw new Error("Attach one voice recording per message.");
          selectedFiles.push({
            file,
            original: file,
            image: false,
            audio: 16,
            sizeChoice: "original"
          });
          renderSelectedFiles();
        } catch (error) {
          $("send-error").textContent = error.message;
        }
      });
    };
  }
  function bindCamera(peer) {
    const cameraOwner = model.active.id;
    const addPhoto = (file) => {
      if (model.active?.id !== cameraOwner || model.conversation !== peer) return;
      if (selectedFiles.length >= 8) {
        $("send-error").textContent = "Choose at most 8 attachments.";
        return;
      }
      selectedFiles.push({
        file,
        original: file,
        image: true,
        sizeChoice: "original"
      });
      renderSelectedFiles();
    };
    $("camera-picker").onchange = () => {
      const file = $("camera-picker").files[0];
      if (file) addPhoto(file);
      $("camera-picker").value = "";
    };
    $("take-photo").onclick = () => {
      closeAttachmentMenu();
      const picker = () => $("camera-picker")?.click();
      if (/Android|iPhone|iPad/i.test(navigator.userAgent)) picker();
      else openCamera(addPhoto, picker);
    };
  }
  function renderSelectedFiles() {
    $("selected-files").replaceChildren();
    selectedFiles.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "selected-file";
      const label = document.createElement("span");
      label.textContent = `${item.file.name} \xB7 ${formatSize(item.file.size)}`;
      if (item.processing) label.textContent += " \xB7 Reducing\u2026";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.onclick = () => {
        selectedFiles.splice(index, 1);
        renderSelectedFiles();
      };
      row.append(label, remove);
      if (item.image) {
        const size = document.createElement("select");
        size.setAttribute("aria-label", `Image size for ${item.original.name}`);
        for (const [value, text] of [
          ["original", "Original image"],
          ["640", "Small \xB7 640 px"],
          ["1280", "Medium \xB7 1280 px"],
          ["1920", "Large \xB7 1920 px"]
        ]) {
          size.add(new Option(text, value));
        }
        size.value = item.sizeChoice;
        size.disabled = item.processing;
        size.onchange = async () => {
          item.sizeChoice = size.value;
          item.processing = true;
          renderSelectedFiles();
          try {
            item.file = item.sizeChoice === "original" ? item.original : await reduceImage(item.original, Number(item.sizeChoice));
          } catch (error) {
            item.file = item.original;
            item.sizeChoice = "original";
            if (selectedFiles.includes(item))
              $("send-error").textContent = error.message;
          } finally {
            item.processing = false;
            if (selectedFiles.includes(item)) renderSelectedFiles();
          }
        };
        const note = document.createElement("small");
        note.textContent = item.sizeChoice === "original" ? "Optional: reduce before sending" : `${formatSize(item.original.size)} \u2192 ${formatSize(item.file.size)} \xB7 WebP, 80% quality \xB7 still image. Original kept if smaller.`;
        row.append(size, note);
      }
      $("selected-files").append(row);
    });
  }
  async function sendMessage(event) {
    event.preventDefault();
    if ($("send-message").disabled) return;
    const owner = model.active.id;
    const peer = model.conversation;
    const composer = $("send-form");
    const content = $("message-body").value;
    const files = [...selectedFiles];
    const reply = replyTo;
    if (files.some((item) => item.processing)) {
      $("send-error").textContent = "Wait for image reduction to finish.";
      return;
    }
    try {
      validateSelection(files.map((item) => item.file));
    } catch (error) {
      $("send-error").textContent = error.message;
      return;
    }
    const finishPreparing = beginActivity("Preparing message");
    $("send-message").classList.add("is-busy");
    $("send-message").setAttribute("aria-busy", "true");
    const sendButton = $("send-message");
    $("send-message").disabled = true;
    const controls = [
      ...$("send-form").querySelectorAll("input, textarea, select, button")
    ];
    controls.forEach((control) => {
      control.disabled = true;
    });
    $("send-error").textContent = "";
    const stillHere = () => model.active?.id === owner && model.conversation === peer && $("send-form") === composer;
    try {
      const attachments = await Promise.all(
        files.map((item) => encodeFile(item.file, item.image, item.audio))
      );
      await api("messaging/send", {
        owner,
        peer,
        content,
        attachments,
        reply_to: reply?.id
      });
      textDrafts.sent(JSON.stringify([owner, peer]), content);
      if (stillHere()) {
        $("message-body").value = "";
        $("message-body").style.height = "44px";
        selectedFiles = [];
        replyTo = null;
        renderReplyPreview();
        renderSelectedFiles();
        await refreshHistory();
        if (stillHere()) {
          renderMessages();
          renderConversations();
        }
      }
    } catch (error) {
      if (stillHere() && $("send-error"))
        $("send-error").textContent = error.message;
    } finally {
      finishPreparing();
      sendButton.classList.remove("is-busy");
      sendButton.removeAttribute("aria-busy");
      controls.forEach((control) => {
        control.disabled = false;
      });
    }
  }
  function renderReplyPreview() {
    const box = $("reply-preview");
    if (!box) return;
    box.replaceChildren();
    box.hidden = !replyTo;
    if (!replyTo) return;
    const quote = document.createElement("span");
    quote.textContent = `Replying to: ${replyTo.content || "Attachment"}`;
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "\xD7";
    cancel.setAttribute("aria-label", "Cancel reply");
    cancel.onclick = () => {
      replyTo = null;
      renderReplyPreview();
    };
    box.append(quote, cancel);
  }
  function createMessageBubble(message, rowSignature) {
    const bubble = document.createElement("article");
    bubble.className = `bubble ${message.direction}`;
    bubble.dataset.messageId = message.id;
    bubble.dataset.signature = rowSignature;
    bubble.classList.toggle(
      "search-match",
      message.id === searchContext?.focusId
    );
    const content = document.createElement("p");
    content.textContent = message.content;
    const meta = deliveryDetails(message);
    if (message.reply) {
      const quote = document.createElement("blockquote");
      quote.className = "message-quote";
      quote.textContent = message.reply.quote || "Attachment";
      bubble.append(quote);
    }
    meta.append(bubbleActions(message));
    bubble.append(content);
    for (const item of message.attachments || [])
      bubble.append(attachmentView(model.active.id, message.id, item));
    bubble.append(meta);
    if (message.reactions?.length) bubble.append(reactionChips(message));
    if (message.direction === "out" && message.send_progress) {
      const work = document.createElement("div");
      work.className = "message-work";
      const label = document.createElement("span");
      const bar = document.createElement("progress");
      bar.max = 100;
      if (message.send_progress.phase === "stamping") {
        label.textContent = "Generating stamp\u2026";
      } else {
        const percent = message.send_progress.percent;
        label.textContent = percent > 0 ? `Sending\u2026 ${percent}%` : "Connecting and sending\u2026";
        if (percent > 0) bar.value = percent;
      }
      bar.setAttribute("aria-label", label.textContent);
      work.append(label, bar);
      bubble.append(work);
    }
    return bubble;
  }
  function deliveryDetails(message) {
    const meta = document.createElement("small");
    const status = deliveryStatus(message.status);
    const time = document.createElement("span");
    time.textContent = shortTime(message.timestamp);
    time.title = new Date(message.timestamp * 1e3).toLocaleString();
    meta.append(time);
    if (message.direction === "out") {
      const mark = document.createElement("span");
      mark.className = "delivery-mark delivery-" + status.tone;
      mark.textContent = status.mark;
      mark.setAttribute("role", "img");
      mark.setAttribute("aria-label", status.label);
      mark.title = status.label;
      meta.append(mark);
    }
    const relay = message.relay_target && message.status !== "delivered" ? ` \xB7 ${message.relay_copies}/${message.relay_target} relay copies` : "";
    meta.title = status.label + relay + (message.queue_error ? " \xB7 " + message.queue_error : "");
    if (message.queued) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "message-cancel";
      cancel.textContent = "\xD7";
      cancel.setAttribute("aria-label", "Stop retries");
      cancel.title = "Stops pending work; already delivered copies cannot be recalled";
      cancel.onclick = async () => {
        try {
          await api("messaging/cancel", {
            owner: model.active.id,
            id: message.id
          });
          await refreshHistory();
          renderMessages();
        } catch (error) {
          showToast(error.message);
        }
      };
      meta.append(cancel);
    }
    return meta;
  }
  function bubbleActions(message) {
    return messageActions(message, {
      Reply: () => {
        replyTo = message;
        renderReplyPreview();
        $("message-body")?.focus();
      },
      Info: () => chatInfo(message.peer, message),
      Copy: () => copyMessage(message),
      Forward: () => forwardMessage(message, refreshHistory, openConversation),
      Delete: () => deleteHistory(message.peer, message, async () => {
        searchVersion++;
        searchState = { key: "", matches: [] };
        if (searchContext)
          searchContext.messages = searchContext.messages.filter(
            (item) => item.id !== message.id
          );
        if (replyTo?.id === message.id) {
          replyTo = null;
          renderReplyPreview();
        }
        await refreshHistory();
        renderConversations();
        renderMessages();
      }),
      React: () => reactToMessage(message, async () => {
        await refreshHistory();
        renderMessages();
      })
    });
  }
  async function loadUnreadMessage(id) {
    const owner = model.active.id, peer = model.conversation;
    const result = await api("messaging/history", { owner, around: id });
    if (model.active?.id !== owner || model.conversation !== peer) return;
    searchContext = {
      owner,
      peer,
      messages: result.messages,
      focusPending: false
    };
    const combined = new Map(
      [...recentMessages, ...result.messages].map((message) => [
        message.id,
        message
      ])
    );
    model.messages = [...combined.values()].sort(
      (a, b) => a.timestamp - b.timestamp
    );
    renderMessages();
  }
  function refreshChatAppearance() {
    const box = $("chat-messages");
    if (!box || !model.conversation) return;
    const preference = model.chatPreferences?.[model.conversation];
    applyChatColor(box, preference?.color);
    const label = $("chat-peer-status");
    if (label)
      label.textContent = `${model.conversation} \xB7 Encrypted LXMF${isMuted(preference) ? " \xB7 Notifications muted" : ""}`;
  }
  function updateBubble(message, rowSignature, old) {
    let bubble = createMessageBubble(message, rowSignature);
    if (old) {
      const sameAttachments = JSON.stringify(message.attachments || []) === old.dataset.attachments;
      const previews = [...old.querySelectorAll(":scope > .attachment")];
      if (sameAttachments && previews.length) {
        old.className = bubble.className;
        old.dataset.signature = rowSignature;
        for (const child of [...old.children]) {
          if (!child.classList.contains("attachment")) child.remove();
        }
        for (const child of [...bubble.children]) {
          if (child.classList.contains("attachment")) continue;
          if (child.tagName === "P" || child.tagName === "BLOCKQUOTE")
            old.insertBefore(child, previews[0]);
          else old.append(child);
        }
        bubble = old;
      } else {
        clearAttachmentPreviews(old);
        old.replaceWith(bubble);
      }
    }
    return bubble;
  }
  function renderMessages() {
    const box = $("chat-messages");
    if (!box || !model.conversation) return;
    $("chat-peer-avatar").innerHTML = peerAvatar(model.conversation);
    $("chat-peer-name").textContent = peerName(model.conversation);
    const relevant = model.messages.filter(
      (message) => message.peer === model.conversation
    );
    refreshChatAppearance();
    const signature2 = JSON.stringify([relevant, dayKey(Date.now() / 1e3)]);
    if (box.dataset.signature === signature2) {
      updateChatScroll(box, renderConversations);
      return;
    }
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 70;
    box.dataset.signature = signature2;
    box.querySelectorAll(".message-date").forEach((row) => row.remove());
    const previous = new Map(
      [...box.children].map((row) => [row.dataset.messageId, row])
    );
    let index = 0;
    let previousDay = null;
    for (const message of relevant) {
      const day = dayKey(message.timestamp);
      if (day !== previousDay) {
        box.insertBefore(
          dateSeparator(message.timestamp),
          box.children[index] || null
        );
        index++;
        previousDay = day;
      }
      const rowSignature = JSON.stringify(message);
      const old = previous.get(message.id);
      if (old?.dataset.signature === rowSignature) {
        if (box.children[index] !== old)
          box.insertBefore(old, box.children[index] || null);
        index++;
        previous.delete(message.id);
        continue;
      }
      const bubble = updateBubble(message, rowSignature, old);
      previous.delete(message.id);
      if (box.children[index] !== bubble)
        box.insertBefore(bubble, box.children[index] || null);
      index++;
      bubble.dataset.attachments = JSON.stringify(message.attachments || []);
    }
    for (const row of previous.values()) {
      clearAttachmentPreviews(row);
      row.remove();
    }
    const hit = searchContext?.focusPending && [...box.children].find(
      (bubble) => bubble.dataset.messageId === searchContext.focusId
    );
    if (hit) {
      hit.scrollIntoView({ block: "center" });
      searchContext.focusPending = false;
    } else if (atBottom || !box.dataset.loaded) box.scrollTop = box.scrollHeight;
    box.dataset.loaded = "true";
    conversationSearch?.highlight();
    updateChatScroll(box, renderConversations);
  }
  function showCompose() {
    const modal = $("compose-dialog");
    modal.innerHTML = `<div class="dialog-top"><h2>New conversation</h2>
    <button data-close aria-label="Close">\xD7</button></div>
    <form id="conversation-form"><label>LXMF destination address
    <input id="destination" placeholder="32 hexadecimal characters" maxlength="32" required autocomplete="off"></label>
    <p class="muted">Use the recipient\u2019s messaging address, not their identity hash.</p>
    <p class="error" id="compose-error"></p><button class="primary">Open conversation</button></form>
    ${model.ownAddress ? `<p class="muted">Your messaging address:</p><p class="address-text">${escapeHTML(model.ownAddress)}</p>` : ""}`;
    $("conversation-form").onsubmit = (event) => {
      event.preventDefault();
      const peer = $("destination").value.trim().toLowerCase();
      if (!/^[0-9a-f]{32}$/.test(peer)) {
        $("compose-error").textContent = "Enter a valid 32-character hexadecimal LXMF address.";
        return;
      }
      if (peer === model.ownAddress) {
        $("compose-error").textContent = "Choose another identity\u2019s messaging address.";
        return;
      }
      modal.close();
      openConversation(peer);
    };
    showDialog("compose-dialog");
  }
  function clearMessageDraft() {
    textDrafts.clear();
    replyTo = null;
    clearTimeout(searchTimer);
    searchVersion++;
    contextVersion++;
    searchState = { key: "", matches: [] };
    searchContext = null;
    appliedHistory = historyRequest;
    recentMessages = [];
    conversationSearch = null;
    selectedFiles = [];
    stopVoiceCapture();
    clearAttachmentPreviews();
  }

  // ui/discovery-updates.js
  function applyDiscovery(previous, change) {
    if (!change.reset && !change.updated.length && !change.removed.length)
      return previous;
    const entries = new Map(
      change.reset ? [] : previous.map((entry) => [entry.address, entry])
    );
    for (const address of change.removed) entries.delete(address);
    for (const entry of change.updated) entries.set(entry.address, entry);
    return [...entries.values()].sort((a, b) => b.received - a.received);
  }

  // ui/automatic-location.js
  function automaticLocation({
    locate,
    send,
    hidden,
    schedule = setTimeout,
    cancel = clearTimeout
  }) {
    let state, timer3, request;
    let due = Date.now() + 6e4;
    const eligible = () => state?.enabled && !state.nativeLocation && !hidden();
    async function refresh2() {
      timer3 = null;
      if (!eligible()) return;
      due = Date.now() + 6e4;
      try {
        request = locate();
        const position = await request.promise;
        if (eligible()) await send(position);
      } catch {
      } finally {
        request = null;
        sync(state);
      }
    }
    function sync(next) {
      state = next;
      if (!eligible()) {
        cancel(timer3);
        timer3 = null;
        request?.cancel();
      } else if (!timer3 && !request) {
        timer3 = schedule(refresh2, Math.max(0, due - Date.now()));
      }
    }
    return sync;
  }

  // ui/station-location.js
  function stationLocation(geolocation) {
    let watch;
    let settled = false;
    let rejectPending;
    const stop = () => {
      if (watch !== void 0) geolocation.clearWatch(watch);
    };
    const promise = new Promise((resolve, reject) => {
      rejectPending = reject;
      if (!geolocation) {
        settled = true;
        reject(new Error("Location is unavailable. Enter coordinates manually."));
        return;
      }
      const finish = (error, position) => {
        if (settled) return;
        settled = true;
        stop();
        if (error) {
          reject(
            new Error(
              error.code === 1 ? "Location permission declined. Enter coordinates manually." : error.code === 3 ? "Location timed out. Try outdoors or enter coordinates manually." : "Could not get a location. Check location services or enter coordinates manually."
            )
          );
        } else {
          const { latitude, longitude, accuracy } = position.coords;
          if (![latitude, longitude, accuracy].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0)
            reject(new Error("The device returned an invalid location."));
          else resolve({ latitude, longitude, accuracy });
        }
      };
      try {
        watch = geolocation.watchPosition(
          (position) => finish(null, position),
          (error) => finish(error),
          { enableHighAccuracy: true, maximumAge: 6e4, timeout: 3e4 }
        );
        if (settled) stop();
      } catch (error) {
        settled = true;
        stop();
        reject(error);
      }
    });
    return {
      promise,
      cancel() {
        if (settled) return;
        settled = true;
        stop();
        rejectPending(new Error("Location request cancelled."));
      }
    };
  }

  // ui/automatic-lora.js
  function automaticLoRaText(state) {
    if (!state?.enabled) return state?.error || "Automatic LoRa is off";
    if (state.error) return state.error;
    const station = state.candidate;
    if (!station) return "Preparing nearby radio profiles\u2026";
    const profile = `${station.frequency / 1e6} MHz \xB7 ${station.bandwidth / 1e3} kHz \xB7 SF${station.sf} \xB7 4/${station.cr}`;
    if (state.heard)
      return `${state.online ? "Traffic heard" : "Radio offline; last heard"}: ${state.heard.name} \xB7 ${profile} \xB7 ${new Date(state.heard.received * 1e3).toLocaleTimeString()}`;
    if (state.phase === "waiting")
      return `Using suggested profile: ${station.name} \xB7 ${profile}. No traffic confirmed; retrying nearby profiles later.`;
    return `Trying ${state.attempt}/${state.total}: ${station.name} \xB7 ${profile}. Listening for Reticulum traffic\u2026`;
  }
  function renderAutomaticLoRa(state) {
    const status = document.getElementById("lora-automatic-status");
    if (status)
      status.textContent = [automaticLoRaText(state), state?.locationError].filter(Boolean).join(" \xB7 ");
    const stop = document.getElementById("lora-automatic-stop");
    if (stop) stop.hidden = !state?.enabled;
  }

  // ui/network-ui.js
  init_core();

  // ui/announce-time.js
  function announceTime(received, now = Date.now() / 1e3) {
    const seconds = Math.max(0, Math.floor(now - received));
    return seconds < 300 ? `${seconds}s ago` : new Date(received * 1e3).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  // ui/connection-status.js
  function connectionCounts(network) {
    const lan = network.interfaces.filter((item) => item.type === "AutoInterface").reduce((sum, item) => sum + item.peers, 0);
    const tcp = network.interfaces.filter(
      (item) => item.type === "TCPClientInterface" && item.online
    ).length;
    return { lan, tcp, total: lan + tcp };
  }
  function connectionStatus(network) {
    if (network.phase !== "running") {
      return {
        connected: false,
        label: network.phase === "starting" ? "Starting Reticulum\u2026" : "Reticulum unavailable"
      };
    }
    if (network.gateway?.serverAvailable)
      return { connected: true, label: "Relay / transport server available" };
    if (network.gateway?.connected)
      return { connected: true, label: "Fallback gateway link active" };
    const links = network.interfaces.filter(
      (item) => item.type === "TCPClientInterface" && item.online
    );
    if (links.some((item) => item.name.includes("Local test"))) {
      return { connected: true, label: "Local test link active" };
    }
    if (links.length) return { connected: true, label: "TCP connected" };
    const peers = network.interfaces.filter((item) => item.type === "AutoInterface").reduce((sum, item) => sum + item.peers, 0);
    return {
      connected: peers > 0,
      label: peers > 0 ? "LAN peers connected" : "No network peers found"
    };
  }

  // ui/network-ui.js
  var syncRadioLocation = automaticLocation({
    locate: () => stationLocation(navigator.geolocation),
    send: (position) => api("radio/automatic/location", position),
    hidden: () => document.hidden
  });
  globalThis.document?.addEventListener(
    "visibilitychange",
    () => syncRadioLocation(model.network.autoLora)
  );
  var selectedAnnounce = null;
  var lastDiscoveryRefresh = 0;
  var discoveryCursor = null;
  var actions;
  var announcePage = 0;
  var announceQuery = "";
  var ANNOUNCES_PER_PAGE = 100;
  function initAnnounces(callbacks) {
    actions = callbacks;
  }
  async function refreshNetwork() {
    const interval = ["browse", "announces"].includes(model.tab) ? 1e4 : 3e4;
    const refreshDiscovery = Date.now() - lastDiscoveryRefresh >= interval;
    const snapshot = refreshDiscovery ? await api("network/changes", { cursor: discoveryCursor }) : await api("network/status");
    if (snapshot.discovery) {
      model.network.announces = applyDiscovery(
        model.network.announces,
        snapshot.discovery
      );
      discoveryCursor = snapshot.discovery.cursor;
      delete snapshot.discovery;
    }
    model.network = { ...model.network, ...snapshot };
    if (refreshDiscovery) lastDiscoveryRefresh = Date.now();
    renderNetworkStatus();
    renderAutomaticLoRa(model.network.autoLora);
    syncRadioLocation(model.network.autoLora);
  }
  function renderNetworkStatus() {
    const network = model.network;
    const { connected, label } = connectionStatus(network);
    const { lan: localPeers, tcp, total } = connectionCounts(network);
    $("connection-open").innerHTML = `<span class="dot ${connected ? "connected" : ""}"></span>${network.error && !network.localEnabled && network.phase === "running" ? "LAN unavailable \xB7 " : ""}${escapeHTML(label || network.phase)}<span>\u2304</span>`;
    document.querySelector(".sidebar-footer").textContent = network.phase === "running" ? `${total} peer connections \xB7 ${localPeers} LAN / ${tcp} TCP` : `Reticulum \xB7 ${network.phase}`;
    $("connection-dialog").innerHTML = `<div class="dialog-top"><h2>Connection status</h2>
      <button data-close aria-label="Close">\xD7</button></div>
    <div class="status-row"><span>Reticulum core</span><strong>${escapeHTML(network.phase)}</strong></div>
    <div class="status-row"><span>Local peer discovery</span><strong>${network.localEnabled ? `${localPeers} peers found` : "Disabled"}</strong></div>
    <div class="status-row"><span>Relay discovery</span><strong>${network.gateway?.serverAvailable ? "Reachable " + escapeHTML(network.gateway.server.kind) : "Awaiting announce"}</strong></div>
    ${connectionInterfaces(network.interfaces)}
    ${network.autoLora?.enabled ? `<p role="status">${escapeHTML(automaticLoRaText(network.autoLora))}</p>` : ""}
    <div class="status-row"><span>Received / sent</span><strong>${network.rx || 0} / ${network.tx || 0} bytes</strong></div>
    <div class="status-row"><span>Fallback gateway</span><strong>${network.gateway ? escapeHTML(network.gateway.host + ":" + network.gateway.port + " \xB7 " + network.gateway.phase.replaceAll("_", " ")) : "Disabled"}</strong></div>
    ${network.error ? `<p class="error">${escapeHTML(network.error)}</p>` : ""}
    <p class="notice">Configure interfaces and the fallback gateway in Settings.</p>`;
  }
  function connectionInterfaces(interfaces) {
    const children = /* @__PURE__ */ new Set();
    const listeners = interfaces.filter((i) => i.type === "TCPServerInterface");
    const groups = new Map(
      listeners.map((listener) => {
        const name = listener.name.match(/\[([^/]+)\//)?.[1];
        const clients = name ? interfaces.filter((i) => i.name.includes(`[Client on ${name}/`)) : [];
        clients.forEach((i) => children.add(i));
        return [listener, clients];
      })
    );
    return interfaces.filter((i) => !children.has(i)).map((item) => {
      const clients = groups.get(item);
      const name = item.name.match(/\[(.*)\]/)?.[1] || item.name;
      const state = !item.online ? "Offline" : clients ? `${clients.length} clients` : item.type === "RNodeInterface" ? `${item.radio?.frequency / 1e6 || "\u2014"} MHz \xB7 SF${item.radio?.sf || "\u2014"}` : item.type === "AutoInterface" ? `${item.peers} peers` : "Connected";
      return `<section class="connection-interface"><div class="status-row"><span>${clients ? "TCP interface \xB7 " : ""}${escapeHTML(name)}</span><strong>${escapeHTML(state)}</strong></div>${clients?.map((client) => `<div class="connection-client"><span>${escapeHTML(client.name.match(/\/([^/\]]+)\]/)?.[1] || client.name)}</span><span>${client.online ? "Connected" : "Offline"}</span></div>`).join("") || ""}</section>`;
    }).join("");
  }
  function renderAnnounces() {
    const query = $("search").value.trim().toLowerCase();
    if (query !== announceQuery) {
      announceQuery = query;
      announcePage = 0;
    }
    const entries = model.network.announces.filter(
      (entry) => `${entry.address} ${entry.display_name || ""} ${entry.kind} ${entry.data}`.toLowerCase().includes(query)
    );
    const pages = Math.max(1, Math.ceil(entries.length / ANNOUNCES_PER_PAGE));
    announcePage = Math.min(announcePage, pages - 1);
    const visible = entries.slice(
      announcePage * ANNOUNCES_PER_PAGE,
      (announcePage + 1) * ANNOUNCES_PER_PAGE
    );
    const list = $("list-content");
    const signature2 = JSON.stringify([
      query,
      announcePage,
      entries.length,
      selectedAnnounce,
      model.network.phase,
      visible,
      visible.map((entry) => freshness(entry.received))
    ]);
    if (list.dataset.announcePage === signature2 && list.querySelector(".announce-page"))
      return;
    list.dataset.announcePage = signature2;
    list.replaceChildren();
    if (!entries.length) {
      $("list-content").innerHTML = `<div class="list-empty"><strong>${query ? "No matches" : "No announces received"}</strong>
      ${model.network.phase === "running" ? "Listening for live Reticulum announces." : "The network is not running."}</div>`;
      return;
    }
    appendAnnounceNavigation(list, pages, entries.length);
    for (const entry of visible) list.append(announceButton(entry));
  }
  function appendAnnounceNavigation(list, pages, total) {
    const navigation = document.createElement("div");
    navigation.className = "announce-page";
    navigation.setAttribute("aria-label", "Announce pages");
    for (const [label, direction] of [
      ["Previous", -1],
      ["Next", 1]
    ]) {
      const button = document.createElement("button");
      button.textContent = label;
      button.disabled = direction < 0 ? announcePage === 0 : announcePage === pages - 1;
      button.onclick = () => {
        announcePage += direction;
        renderAnnounces();
        list.scrollTop = 0;
      };
      navigation.append(button);
    }
    const count = document.createElement("span");
    count.textContent = `${announcePage + 1} / ${pages} \xB7 ${total}`;
    navigation.insertBefore(count, navigation.lastChild);
    list.append(navigation);
  }
  function announceButton(entry) {
    const button = document.createElement("button");
    button.className = "announce-item compact-announce";
    const kind = {
      node: "nomadnet",
      lxmf: "station",
      nomadpl: "nomadpl",
      dns: "dns",
      group: "group",
      relay: "relay",
      transport: "transport"
    }[entry.kind] || "unknown";
    const label = {
      nomadnet: "NomadNet",
      station: "Station",
      nomadpl: "NomadPL",
      dns: "DNS",
      group: "Group hub",
      relay: "Relay",
      transport: "Transport",
      unknown: "Other"
    }[kind];
    button.classList.add("entry-" + kind);
    button.classList.toggle("entry-selected", selectedAnnounce === entry.address);
    button.title = label + " \xB7 " + entry.address;
    applyFreshness(button, entry.received);
    button.innerHTML = `<div class="announce-heading"><strong>${escapeHTML(entry.display_name || label)}</strong><time data-announce-received="${entry.received}" title="${escapeHTML(new Date(entry.received * 1e3).toLocaleString())}">${announceTime(entry.received)}</time></div><div class="announce-meta"><small class="entry-kind">${label}</small><small class="announce-hash">${escapeHTML(entry.address)}</small></div>`;
    button.onclick = () => showAnnounce(entry);
    return button;
  }
  function openContactAnnounce(address, onBack2) {
    const entry = [...model.network.announces || []].filter((item) => item.address === address && item.kind === "lxmf").sort((a, b) => b.received - a.received)[0];
    showAnnounce(
      entry || {
        address,
        kind: "lxmf",
        identity: "Not available",
        data: "No announce received in this session."
      },
      onBack2
    );
  }
  function showAnnounce(entry, onBack2 = null) {
    selectedAnnounce = entry.address;
    renderAnnounces();
    $("detail").innerHTML = `${onBack2 ? `<header class="chat-header"><button id="announce-back" aria-label="Back to chat" title="Back to chat">\u2190</button><strong>Contact</strong></header>` : `<button id="announce-back" class="back-button">\u2190 Back</button>`}
    <div class="browse-panel"><div class="eyebrow small">LIVE ANNOUNCE</div><h1>${escapeHTML(entry.kind === "dns" ? entry.display_name || "DNS server" : "Reticulum destination")}</h1>
    <p class="address-text">${escapeHTML(entry.address)}</p><h3>Identity hash</h3>
    <p class="address-text">${escapeHTML(entry.identity)}</p><h3>Application data</h3>
    <pre class="announce-data"></pre><p class="muted">Received ${entry.received ? new Date(entry.received * 1e3).toLocaleString() : "not available in this session"}.
    Announce data is untrusted and displayed as text.</p></div>`;
    $("detail").querySelector("pre").textContent = entry.data || "None";
    if (entry.kind === "lxmf" || entry.kind === "dns") {
      const action = document.createElement("button");
      action.className = "primary";
      action.textContent = entry.kind === "lxmf" ? "Message" : "Add DNS server";
      action.onclick = () => entry.kind === "lxmf" ? actions.onMessage(entry.address) : actions.onDNS(entry.address);
      $("detail").querySelector(".browse-panel").append(action);
    }
    if (entry.kind === "lxmf" && model.active) {
      const owner = model.active.id;
      const block = document.createElement("button");
      block.className = "contact-block-action";
      const update = () => {
        block.textContent = (model.blockedContacts || []).includes(entry.address) ? "Unblock contact" : "Block contact";
      };
      update();
      block.onclick = async () => {
        const blocked = !(model.blockedContacts || []).includes(entry.address);
        if (blocked && !window.confirm(
          "Block this contact? New messages and notifications will be ignored. Saved history stays available."
        ))
          return;
        block.disabled = true;
        try {
          const result = await api("messaging/block", {
            owner,
            peer: entry.address,
            blocked
          });
          if (model.active?.id !== owner) return;
          model.blockedContacts = result.blocked;
          update();
          showToast(blocked ? "Contact blocked" : "Contact unblocked");
        } catch (error) {
          showToast(error.message);
        } finally {
          block.disabled = false;
        }
      };
      $("detail").querySelector(".browse-panel").append(block);
    }
    if (["node", "nomadpl"].includes(entry.kind)) {
      const open2 = document.createElement("button");
      open2.className = "primary";
      open2.textContent = "Open site";
      open2.onclick = () => document.dispatchEvent(
        new CustomEvent("cixnet-open-node", {
          detail: entry.kind === "nomadpl" ? `nomadpl://${entry.address}/` : entry.address
        })
      );
      $("detail").querySelector(".browse-panel").append(open2);
    }
    document.querySelector(".app-body").classList.add("mobile-content");
    $("announce-back").onclick = onBack2 || (() => document.querySelector(".app-body").classList.remove("mobile-content"));
  }
  function updateAnnounceTimes() {
    if (model.tab !== "announces") return;
    document.querySelectorAll("time[data-announce-received]").forEach((element) => {
      element.textContent = announceTime(
        Number(element.dataset.announceReceived)
      );
    });
  }

  // ui/rnode-ui.js
  init_core();
  function initRNode({ onSave }) {
    const dialog2 = document.createElement("dialog");
    dialog2.id = "rnode-dialog";
    dialog2.innerHTML = `<form id="rnode-form"><div class="dialog-top"><h2>RNode</h2><button type="button" data-close aria-label="Close">\xD7</button></div>
    <label>Name<input id="rnode-name" required maxlength="60"></label>
    <label>Connection<select id="rnode-transport"><option value="usb">USB</option><option value="ble">Bluetooth LE</option><option value="classic">Bluetooth Classic</option></select></label>
    <label><span id="rnode-port-label">USB port</span><input id="rnode-port" list="rnode-ports" placeholder="COM3 or /dev/ttyUSB0" required><datalist id="rnode-ports"></datalist></label>
    <button type="button" id="rnode-refresh">Refresh USB ports</button>
    <p id="rnode-bluetooth-status" role="status"></p>
    <label>Hardware band<select id="rnode-band"><option value="900">850\u2013950 MHz</option><option value="400">420\u2013520 MHz</option><option value="2400">2.4\u20132.5 GHz</option></select></label>
    <div class="station-position"><label>Frequency (MHz)<input id="rnode-frequency" type="number" step="0.000001" required></label>
    <label>Bandwidth<select id="rnode-bandwidth">${[7800, 10400, 15600, 20800, 31250, 41700, 62500, 125e3, 25e4, 5e5].map((b) => `<option value="${b}">${b / 1e3} kHz</option>`).join("")}</select></label></div>
    <div class="station-position"><label>Spreading factor<input id="rnode-sf" type="number" min="5" max="12" required></label>
    <label>Coding rate<select id="rnode-cr">${[5, 6, 7, 8].map((c) => `<option value="${c}">4/${c}</option>`).join("")}</select></label>
    <label>TX power (dBm)<input id="rnode-power" type="number" min="0" max="22" required></label></div>
    <label class="toggle"><span>Receive only</span><input id="rnode-receive" type="checkbox"></label>
    <details><summary>Advanced radio options</summary><label>Reticulum fields (JSON)<textarea id="rnode-options" rows="4" spellcheck="false"></textarea></label></details>
    <p id="rnode-profile" class="muted"></p><p class="muted">Save this draft, then save Settings to apply it. Frequency must match the radio\u2019s hardware band.</p>
    <p id="rnode-error" role="alert" class="error"></p><button type="submit" class="primary">Save radio settings</button></form>`;
    document.body.append(dialog2);
    let editing = null;
    $("rnode-band").onchange = bandLimits;
    const refresh2 = bindRadioDevices(dialog2);
    $("rnode-form").onsubmit = (event) => {
      event.preventDefault();
      let options;
      try {
        options = JSON.parse($("rnode-options").value || "{}");
      } catch {
        $("rnode-error").textContent = "Advanced options must be valid JSON.";
        return;
      }
      const item = {
        options,
        name: $("rnode-name").value.trim(),
        type: "RNodeInterface",
        enabled: true,
        serialPort: $("rnode-port").value.trim(),
        transport: $("rnode-transport").value,
        band: $("rnode-band").value,
        frequency: Math.round(Number($("rnode-frequency").value) * 1e6),
        bandwidth: Number($("rnode-bandwidth").value),
        sf: Number($("rnode-sf").value),
        cr: Number($("rnode-cr").value),
        txpower: Number($("rnode-power").value),
        receiveOnly: $("rnode-receive").checked
      };
      onSave(item, editing);
      dialog2.close();
      showToast("Radio draft saved; save Settings to apply it");
    };
    return async function open2(item = null, index = null, station = null) {
      editing = index;
      populateRadio(item, station);
      showDialog("rnode-dialog");
      try {
        await refresh2();
      } catch (error) {
        $("rnode-error").textContent = error.message;
      }
    };
  }
  function bandLimits() {
    const [min, max] = { 400: [420, 520], 900: [850, 950], 2400: [2400, 2500] }[$("rnode-band").value];
    $("rnode-frequency").min = min;
    $("rnode-frequency").max = max;
  }
  function connectionControls() {
    const bluetooth = $("rnode-transport").value !== "usb";
    $("rnode-port-label").textContent = bluetooth ? "Bluetooth device address" : "USB port";
    $("rnode-port").placeholder = bluetooth ? "AA:BB:CC:DD:EE:FF" : "COM3 or /dev/ttyUSB0";
    $("rnode-refresh").textContent = bluetooth ? "Scan for RNodes" : "Refresh USB ports";
  }
  function bindRadioDevices(dialog2) {
    let revision = 0;
    let timer3;
    let waitingForBluetooth = false;
    let permissionDeadline = 0;
    let radioDevices = [];
    dialog2.addEventListener("close", () => {
      revision++;
      clearTimeout(timer3);
      waitingForBluetooth = false;
    });
    async function refresh2(scan = false) {
      const request = ++revision;
      clearTimeout(timer3);
      const selectedTransport = $("rnode-transport").value;
      const bluetooth = selectedTransport !== "usb";
      const result = await api(
        bluetooth ? "radio/bluetooth" : "radio/ports",
        bluetooth ? { scan } : {}
      );
      if (request !== revision || !dialog2.open || $("rnode-transport").value !== selectedTransport)
        return;
      if (!bluetooth && !result.supported) {
        const available = await api("radio/bluetooth", {});
        if (request !== revision || !dialog2.open) return;
        if (available.supported) {
          $("rnode-transport").value = "ble";
          $("rnode-port").value = "";
          connectionControls();
          return refresh2();
        }
      }
      $("rnode-form").querySelector('[type="submit"]').disabled = !result.supported;
      $("rnode-ports").replaceChildren();
      radioDevices = result.devices || [];
      for (const device of bluetooth ? radioDevices : result.ports || [])
        $("rnode-ports").append(
          new Option(
            bluetooth ? `${device.name} \xB7 ${device.transport === "ble" ? "BLE" : "Classic"}` : device.description,
            bluetooth ? device.address : device.port
          )
        );
      if (bluetooth) {
        if (scan && (!result.permitted || !result.enabled)) {
          waitingForBluetooth = true;
          permissionDeadline = Date.now() + 45e3;
        }
        $("rnode-bluetooth-status").textContent = !result.supported ? "Bluetooth RNodes currently require Android." : !result.permitted ? "Allow Bluetooth access when prompted." : !result.enabled ? "Turn Bluetooth on when prompted." : result.error || (result.scanning ? "Scanning\u2026 choose a radio address from the list." : "Choose a paired or discovered radio, or enter its address.");
        if (waitingForBluetooth && Date.now() > permissionDeadline)
          waitingForBluetooth = false;
        if (waitingForBluetooth && result.permitted && result.enabled) {
          waitingForBluetooth = false;
          return refresh2(true);
        }
        if (result.scanning || waitingForBluetooth)
          timer3 = setTimeout(
            () => refresh2().catch((error) => {
              $("rnode-error").textContent = error.message;
            }),
            1e3
          );
      } else {
        $("rnode-bluetooth-status").textContent = "";
        if (!$("rnode-port").value && result.ports?.length === 1)
          $("rnode-port").value = result.ports[0].port;
      }
    }
    $("rnode-transport").onchange = () => {
      $("rnode-port").value = "";
      connectionControls();
      refresh2().catch((error) => showToast(error.message));
    };
    $("rnode-port").oninput = () => {
      const device = radioDevices.find(
        (device2) => device2.address.toLowerCase() === $("rnode-port").value.toLowerCase()
      );
      if (device) $("rnode-transport").value = device.transport;
    };
    $("rnode-refresh").onclick = () => refresh2(true).catch((error) => showToast(error.message));
    return refresh2;
  }
  function populateRadio(item, station) {
    $("rnode-options").value = JSON.stringify(item?.options || {}, null, 2);
    const radio = {
      name: "RNode",
      transport: "usb",
      serialPort: "",
      band: "900",
      frequency: 915e6,
      bandwidth: 5e5,
      sf: 10,
      cr: 5,
      txpower: 0,
      receiveOnly: false,
      ...item
    };
    if (station)
      for (const key2 of ["frequency", "bandwidth", "sf", "cr"])
        radio[key2] = station[key2];
    for (const [id, key2] of [
      ["name", "name"],
      ["transport", "transport"],
      ["port", "serialPort"],
      ["band", "band"],
      ["bandwidth", "bandwidth"],
      ["sf", "sf"],
      ["cr", "cr"],
      ["power", "txpower"]
    ])
      $("rnode-" + id).value = radio[key2];
    $("rnode-frequency").value = radio.frequency / 1e6;
    bandLimits();
    $("rnode-receive").checked = radio.receiveOnly;
    $("rnode-profile").textContent = station ? "Profile from " + station.name : "";
    $("rnode-error").textContent = "";
    connectionControls();
  }

  // ui/stations-ui.js
  init_core();

  // ui/station-transfer.js
  function stationTransfer(api2, {
    owner,
    url,
    onProgress,
    isCurrent = () => true,
    wait = () => new Promise((resolve) => setTimeout(resolve, 500))
  }) {
    let job;
    let cancelled = false;
    let cancelRequest;
    function cancel() {
      cancelled = true;
      if (job && !cancelRequest) {
        cancelRequest = api2("browser/cancel", { owner, id: job.id });
        cancelRequest.catch(() => {
        });
      }
    }
    function stopped() {
      if (!isCurrent()) cancel();
      return cancelled;
    }
    const done = (async () => {
      onProgress({ phase: "finding_path", progress: 0 });
      try {
        job = await api2("browser/open", {
          owner,
          url,
          max_bytes: 4 * 1024 * 1024
        });
        if (stopped()) {
          cancel();
          return { cancelled: true };
        }
        while (!["done", "error", "cancelled"].includes(job.phase)) {
          onProgress(job);
          await wait();
          if (stopped()) return { cancelled: true };
          job = await api2("browser/status", { owner, id: job.id });
          if (stopped()) return { cancelled: true };
        }
        if (job.phase === "cancelled") return { cancelled: true };
        if (job.phase !== "done")
          throw new Error(job.error || "Station transfer failed");
        onProgress({ phase: "importing", progress: 1 });
        const result = await api2("stations/from-download", { owner, id: job.id });
        return { cancelled: false, ...result };
      } catch (error) {
        if (cancelled) return { cancelled: true };
        throw error;
      }
    })();
    return { done, cancel };
  }

  // ui/stations-ui.js
  function initStations({ onProfile } = {}) {
    const dialog2 = document.createElement("dialog");
    dialog2.id = "stations-dialog";
    dialog2.innerHTML = `<div class="dialog-top"><h2>Radio stations</h2><button type="button" aria-label="Close">\xD7</button></div>
    <div class="station-position"><button type="button" id="lora-automatic">Automatic LoRa mode</button><button type="button" id="lora-automatic-stop" hidden>Stop automatic mode</button></div>
    <p id="lora-automatic-status" role="status"></p>
    <p>Choose a nearby station to try its radio settings.</p>
    <div class="station-position"><label>Latitude<input id="stations-lat" type="number" min="-90" max="90" step="any"></label>
    <label>Longitude<input id="stations-lon" type="number" min="-180" max="180" step="any"></label>
    <button type="button" id="stations-sort">Sort by distance</button>
    <button type="button" id="stations-locate">Use my location</button>
    </div><p id="stations-location-status" role="status"></p>
    <p class="muted">Position stays on this client. Leave both fields empty to sort by last heard.</p>
    <details><summary>Update station directory</summary><button type="button" id="stations-web">Update over Internet</button>
    <label>Import compiled list<input type="file" id="stations-file" accept=".json,application/json"></label>
    <label>Reticulum file address<input id="stations-url" value="1bedd262220cb020d1f44ebaeb06524c:/file/stations-v1.json" placeholder="destination:/file/stations-v1.json"></label>
    <button type="button" id="stations-radio">Update over Reticulum</button>
    <button type="button" id="stations-cancel" hidden>Cancel update</button>
    <progress id="stations-progress" max="1" hidden aria-label="Station directory download"></progress>
    <p id="stations-transfer-status" role="status"></p>
    <p class="muted">Updates use bandwidth. Reticulum files may be up to 4 MiB; allow time on slow links. Automatic LoRa uses the saved list; refresh it when travelling.</p>
    </details><p id="stations-status" role="status"></p><div id="stations-results"></div>`;
    document.body.append(dialog2);
    dialog2.querySelector("button").onclick = () => dialog2.close();
    let timer3;
    let revision = 0;
    dialog2.addEventListener("close", () => {
      revision++;
      clearTimeout(timer3);
    });
    async function render() {
      clearTimeout(timer3);
      const request = ++revision;
      const lat = $("stations-lat").value.trim();
      const lon = $("stations-lon").value.trim();
      const position = lat || lon ? {
        latitude: lat ? Number(lat) : null,
        longitude: lon ? Number(lon) : null
      } : {};
      try {
        const result = await api("stations/list", position);
        if (request !== revision || !dialog2.open) return;
        $("stations-status").textContent = `${result.stations.length} stations \xB7 ${result.profiles.length} radio profiles. Directory: ${result.compiled_at ? new Date(result.compiled_at * 1e3).toLocaleDateString() : "not imported"}. ${result.refresh.phase === "loading" ? "Updating\u2026" : result.refresh.error || ""}`;
        $("stations-results").innerHTML = result.stations.length ? `<div class="station-table-scroll"><table class="station-table"><thead><tr><th>Station</th><th>Distance</th><th>MHz / kHz</th><th>SF / CR</th><th>Last heard</th><th>Location</th><th>Radio</th></tr></thead><tbody>${result.stations.slice(0, 500).map((s, index) => {
          const lat2 = Number(s.latitude), lon2 = Number(s.longitude);
          const located = s.latitude != null && s.longitude != null && Number.isFinite(lat2) && Number.isFinite(lon2) && Math.abs(lat2) <= 90 && Math.abs(lon2) <= 180;
          const maps = located ? `https://www.google.com/maps/search/?api=1&query=${lat2},${lon2}` : "";
          const nav = located ? `geo:${lat2},${lon2}?q=${lat2},${lon2}(${encodeURIComponent(s.name)})` : "";
          return `<tr><td><strong>${escapeHTML(s.name)}</strong><small>${escapeHTML(s.sources.join(" + "))}</small></td><td>${s.distance_km == null ? "\u2014" : escapeHTML(s.distance_km) + " km"}</td><td>${s.frequency / 1e6} / ${s.bandwidth / 1e3}</td><td>SF${s.sf} \xB7 4/${s.cr}</td><td>${s.last_seen ? escapeHTML(new Date(s.last_seen * 1e3).toLocaleDateString()) : "Not heard"}</td><td>${located ? `<a href="${maps}" target="_blank" rel="noopener noreferrer">Map</a> <a href="${nav}" target="_blank" rel="noopener noreferrer">Navigate</a>` : "\u2014"}</td><td><button type="button" data-radio-profile="${index}">Use</button></td></tr>`;
        }).join("")}</tbody></table></div>` : "No stations saved yet.";
        $("stations-results").querySelectorAll("[data-radio-profile]").forEach((button) => {
          button.onclick = () => onProfile?.(result.stations[Number(button.dataset.radioProfile)]);
        });
        if (result.stations.length > 500)
          $("stations-results").insertAdjacentText(
            "beforeend",
            "Showing the first 500 stations; use your position to show the closest first."
          );
        if (result.refresh.phase === "loading" && dialog2.open)
          timer3 = setTimeout(render, 1e3);
      } catch (error) {
        if (request !== revision || !dialog2.open) return;
        $("stations-status").textContent = error.message;
      }
    }
    $("stations-open").onclick = () => {
      showDialog("stations-dialog");
      render();
      renderAutomaticLoRa(model.network.autoLora);
    };
    bindLocation(dialog2, render);
    bindDirectoryImport(render);
    bindRadioTransfer(dialog2, render);
  }
  function bindLocation(dialog2, render) {
    let locationRequest;
    dialog2.addEventListener("close", () => locationRequest?.cancel());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) locationRequest?.cancel();
    });
    $("lora-automatic").onclick = async () => {
      if (locationRequest) return;
      const button = $("lora-automatic");
      button.disabled = true;
      $("lora-automatic-status").textContent = "Getting location\u2026";
      try {
        const lat = $("stations-lat").value.trim();
        const lon = $("stations-lon").value.trim();
        let position;
        if (lat && lon && !model.network.autoLora?.nativeLocation)
          position = { latitude: Number(lat), longitude: Number(lon) };
        else {
          locationRequest = stationLocation(navigator.geolocation);
          position = await locationRequest.promise;
          if (!dialog2.open) return;
          $("stations-lat").value = position.latitude;
          $("stations-lon").value = position.longitude;
        }
        model.network.autoLora = await api("radio/automatic/start", position);
        renderAutomaticLoRa(model.network.autoLora);
        await render();
      } catch (error) {
        $("lora-automatic-status").textContent = error.message;
      } finally {
        locationRequest = null;
        button.disabled = false;
      }
    };
    $("lora-automatic-stop").onclick = async () => {
      try {
        model.network.autoLora = await api("radio/automatic/stop", {});
        renderAutomaticLoRa(model.network.autoLora);
      } catch (error) {
        $("lora-automatic-status").textContent = error.message;
      }
    };
    $("stations-sort").onclick = render;
    $("stations-locate").onclick = async () => {
      if (locationRequest || $("lora-automatic").disabled) return;
      const button = $("stations-locate");
      button.disabled = true;
      $("stations-location-status").textContent = "Getting your location\u2026";
      locationRequest = stationLocation(navigator.geolocation);
      try {
        const position = await locationRequest.promise;
        if (!dialog2.open) return;
        $("stations-lat").value = position.latitude;
        $("stations-lon").value = position.longitude;
        $("stations-location-status").textContent = `Position accuracy: about ${Math.ceil(position.accuracy)} m. Used locally; not announced.`;
        await render();
      } catch (error) {
        $("stations-location-status").textContent = error.message;
      } finally {
        locationRequest = null;
        button.disabled = false;
      }
    };
  }
  function bindDirectoryImport(render) {
    $("stations-web").onclick = async () => {
      try {
        await api("stations/refresh", {});
        await render();
      } catch (error) {
        $("stations-status").textContent = error.message;
      }
    };
    $("stations-file").onchange = async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        if (file.size > 4 * 1024 * 1024)
          throw new Error("Station list exceeds 4 MiB");
        await api("stations/import", { document: await file.text() });
        await render();
      } catch (error) {
        $("stations-status").textContent = error.message;
      } finally {
        event.target.value = "";
      }
    };
  }
  function bindRadioTransfer(dialog2, render) {
    let transfer;
    dialog2.addEventListener("close", () => transfer?.cancel());
    $("stations-cancel").onclick = () => {
      transfer?.cancel();
      $("stations-cancel").disabled = true;
      $("stations-transfer-status").textContent = "Cancelling update\u2026";
    };
    $("stations-radio").onclick = async () => {
      if (transfer) return;
      const owner = model.active?.id;
      if (!owner) return;
      const button = $("stations-radio");
      const cancel = $("stations-cancel");
      const progress2 = $("stations-progress");
      const status = $("stations-transfer-status");
      button.disabled = true;
      $("stations-web").disabled = true;
      $("stations-file").disabled = true;
      cancel.hidden = false;
      cancel.disabled = false;
      progress2.hidden = false;
      try {
        transfer = stationTransfer(api, {
          owner,
          url: $("stations-url").value,
          isCurrent: () => dialog2.open && model.active?.id === owner,
          onProgress(job) {
            const labels = {
              finding_path: "Finding route",
              connecting: "Connecting",
              requesting: "Waiting for directory",
              receiving: "Receiving directory",
              importing: "Saving directory"
            };
            status.textContent = `${labels[job.phase] || job.phase}${job.progress ? ` \xB7 ${Math.round(job.progress * 100)}%` : "\u2026"}`;
            if (job.progress > 0) progress2.value = job.progress;
            else progress2.removeAttribute("value");
            cancel.disabled = job.phase === "importing";
          }
        });
        const result = await transfer.done;
        status.textContent = result.cancelled ? "Update cancelled. Saved stations kept." : `Directory updated \xB7 ${result.imported} stations.`;
        if (dialog2.open && model.active?.id === owner) await render();
      } catch (error) {
        status.textContent = `${error.message}. Saved stations kept.`;
      } finally {
        transfer = null;
        button.disabled = false;
        $("stations-web").disabled = false;
        $("stations-file").disabled = false;
        cancel.hidden = true;
        progress2.hidden = true;
      }
    };
  }

  // ui/settings.js
  init_core();
  var interfaceDrafts = [];
  var editingIndex = null;
  var openRNode;
  var LINK_NAMES = {
    TCPClientInterface: "TCP connection",
    TCPServerInterface: "TCP listener",
    BackboneInterface: "Backbone",
    AutoInterface: "LAN discovery",
    UDPInterface: "UDP",
    SerialInterface: "Serial",
    KISSInterface: "KISS",
    AX25KISSInterface: "AX.25 KISS"
  };
  function saveInterfaceDraft(item, index) {
    if (index === null) {
      interfaceDrafts.push(item);
    } else {
      const original = interfaceDrafts[index];
      item.enabled = original.enabled ?? Boolean(original.host);
      interfaceDrafts[index] = item;
    }
    renderInterfaces();
  }
  function renderInterfaces() {
    $("interface-list").replaceChildren();
    $("radio-interface-list").replaceChildren();
    interfaceDrafts.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "interface-row";
      const radio = item.type === "RNodeInterface";
      const socket = [
        "TCPClientInterface",
        "TCPServerInterface",
        "BackboneInterface"
      ].includes(item.type);
      const enabled = item.enabled ?? Boolean(item.host);
      const live = model.network.interfaces.find(
        (entry) => entry.name.includes(`[ciXnet ${item.name}/`) || entry.name.includes(`[ciXnet ${item.name}]`)
      );
      const saved = model.settings.interfaces.some(
        (entry) => JSON.stringify(entry) === JSON.stringify(item)
      );
      const status = !saved ? "Pending save" : !enabled ? "Disabled" : live?.online ? item.type === "TCPServerInterface" ? "Listening" : "Connected" : "Connecting / retrying";
      row.innerHTML = `<span>${escapeHTML(item.name)}<small>${socket ? `${escapeHTML(LINK_NAMES[item.type] || item.type)} / ${escapeHTML(item.host || "No host")} : ${item.port || "\u2014"} \xB7 ${status}` : radio ? `${item.transport === "ble" ? "Bluetooth LE" : item.transport === "classic" ? "Bluetooth Classic" : "USB"} / ${escapeHTML(item.serialPort)} \xB7 ${item.frequency / 1e6} MHz \xB7 SF${item.sf} \xB7 ${status}${item.receiveOnly ? " \xB7 receive only" : ""}` : `${escapeHTML(LINK_NAMES[item.type] || item.type)} \xB7 ${status}`}</small></span>`;
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.checked = enabled;
      toggle.setAttribute("aria-label", `Enable ${item.name}`);
      toggle.onchange = () => {
        item.enabled = toggle.checked;
        renderInterfaces();
      };
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = "Edit";
      edit.onclick = () => {
        if (radio) {
          openRNode(item, index);
          return;
        }
        $("interface-type").closest("details").open = true;
        editingIndex = index;
        $("interface-type").value = item.type;
        $("interface-options").value = JSON.stringify(
          item.options || {},
          null,
          2
        );
        $("interface-name").value = item.name;
        $("interface-host").value = item.host || "";
        $("interface-port").value = item.port || 4242;
        $("interface-add").textContent = "Update";
        $("interface-type").onchange();
        $("interface-name").focus();
      };
      row.append(toggle, edit);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.onclick = () => {
        interfaceDrafts.splice(index, 1);
        editingIndex = null;
        $("interface-add").textContent = "Add";
        renderInterfaces();
      };
      row.append(remove);
      $(radio ? "radio-interface-list" : "interface-list").append(row);
    });
    if (!$("radio-interface-list").childElementCount) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No radio added yet. You can use ciXnet without one.";
      $("radio-interface-list").append(empty);
    }
  }
  function openSettings() {
    $("theme-mode").value = document.documentElement.dataset.themePreference || "dark";
    $("check-updates").checked = model.settings.checkUpdates !== false;
    $("local-discovery").checked = model.settings.localDiscovery;
    const discovery = model.settings.discoverySchedule || {};
    $("discovery-mode").value = discovery.mode || "automatic";
    $("discovery-window").value = discovery.scanMinutes || 5;
    $("discovery-retry").value = discovery.retryMinutes || 60;
    $("transport-enabled").checked = model.settings.transportEnabled || false;
    $("local-options").value = JSON.stringify(
      model.settings.localOptions || {},
      null,
      2
    );
    $("fallback").checked = model.settings.fallback;
    $("fallback-host").value = model.settings.fallbackHost || "gw.cixnet.org";
    $("fallback-port").value = model.settings.fallbackPort || 4242;
    const gateway = model.network.gateway;
    $("fallback-status").textContent = gateway ? `${gateway.host}:${gateway.port} \xB7 ${gateway.phase.replaceAll("_", " ")}` : "Automatic gateway";
    $("media").value = model.settings.media;
    $("announce-minutes").value = model.settings.announceMinutes;
    $("propagation-servers").value = (model.settings.propagationServers || []).join("\n");
    $("delivery-mode").value = model.settings.deliveryMode || "auto";
    $("mailbox-check-minutes").value = model.settings.mailboxCheckMinutes ?? 5;
    $("propagation-discovered").replaceChildren(
      new Option("Discovered relays\u2026", "")
    );
    for (const entry of model.network.announces.filter(
      (item) => item.kind === "relay"
    )) {
      $("propagation-discovered").add(
        new Option(
          `${entry.display_name || "Relay"} \xB7 ${entry.address.slice(0, 8)}\u2026`,
          entry.address
        )
      );
    }
    $("propagation-status").textContent = "Save changes before checking mailboxes. Automatic checks visit each configured relay.";
    interfaceDrafts = structuredClone(model.settings.interfaces);
    editingIndex = null;
    $("interface-type").value = "TCPClientInterface";
    $("interface-type").onchange();
    $("interface-options").value = "";
    $("interface-add").textContent = "Add";
    $("settings-error").textContent = "";
    renderInterfaces();
    $("settings-dialog").unsavedState = () => interfaceDrafts;
    showDialog("settings-dialog");
    refreshProtection().catch((error) => showToast(error.message));
  }
  async function saveSettings(event) {
    event.preventDefault();
    let localOptions;
    try {
      localOptions = JSON.parse($("local-options").value || "{}");
    } catch {
      $("settings-error").textContent = "LAN discovery options must be valid JSON.";
      return;
    }
    const settings = {
      localOptions,
      discoverySchedule: {
        mode: $("discovery-mode").value,
        scanMinutes: Number($("discovery-window").value),
        retryMinutes: Number($("discovery-retry").value)
      },
      checkUpdates: $("check-updates").checked,
      transportEnabled: $("transport-enabled").checked,
      localDiscovery: $("local-discovery").checked,
      fallback: $("fallback").checked,
      fallbackHost: $("fallback-host").value.trim(),
      fallbackPort: Number($("fallback-port").value),
      media: $("media").value,
      announceMinutes: Number($("announce-minutes").value),
      interfaces: structuredClone(interfaceDrafts),
      propagationServers: $("propagation-servers").value.split(/[\s,;]+/).filter(Boolean),
      deliveryMode: $("delivery-mode").value,
      mailboxCheckMinutes: Number($("mailbox-check-minutes").value)
    };
    try {
      const result = await api("settings", settings);
      model.settings = settings;
      $("settings-dialog").close();
      showToast(
        result.restartRequired ? "Interfaces applied; restart ciXnet to change transport forwarding" : "Settings saved and interfaces applied"
      );
    } catch (error) {
      $("settings-error").textContent = error.message;
    }
  }
  function initSettings({ onManageIdentity }) {
    $("discovery-scan").onclick = async () => {
      try {
        await api("settings/discovery/scan", {});
        showToast("Local discovery scan requested");
      } catch (error) {
        showToast(error.message);
      }
    };
    bindSettingsTabs();
    bindRadioSettings();
    bindDeliverySettings();
    bindInterfaceEditor();
    $("settings-open").onclick = openSettings;
    $("mobile-settings-open").onclick = openSettings;
    $("settings-form").onsubmit = saveSettings;
    $("settings-identity").onclick = () => {
      $("settings-dialog").close();
      onManageIdentity(model.active);
    };
  }
  function bindSettingsTabs() {
    const tabs2 = [...document.querySelectorAll("[data-settings-tab]")];
    const sectionScroll = /* @__PURE__ */ new Map();
    function selectTab(tab, focus = false) {
      const content = $("settings-form").querySelector(".settings-content");
      const previous = tabs2.find(
        (item) => item.getAttribute("aria-selected") === "true"
      );
      if (previous) sectionScroll.set(previous.id, content.scrollTop);
      for (const item of tabs2) {
        const selected = item === tab;
        item.setAttribute("aria-selected", String(selected));
        item.tabIndex = selected ? 0 : -1;
        $(item.getAttribute("aria-controls")).hidden = !selected;
      }
      if (focus) tab.focus();
      content.scrollTop = sectionScroll.get(tab.id) || 0;
    }
    tabs2.forEach((tab, index) => {
      tab.onclick = () => selectTab(tab);
      tab.onkeydown = (event) => {
        let next;
        if (event.key === "ArrowDown") next = (index + 1) % tabs2.length;
        if (event.key === "ArrowUp")
          next = (index + tabs2.length - 1) % tabs2.length;
        if (event.key === "Home") next = 0;
        if (event.key === "End") next = tabs2.length - 1;
        if (next !== void 0) {
          event.preventDefault();
          selectTab(tabs2[next], true);
        }
      };
    });
    $("settings-form").addEventListener(
      "invalid",
      (event) => {
        const panel = event.target.closest('[role="tabpanel"]');
        if (panel) selectTab($(panel.getAttribute("aria-labelledby")));
        for (let parent = event.target.parentElement; parent; parent = parent.parentElement) {
          if (parent.tagName === "DETAILS") parent.open = true;
        }
      },
      true
    );
  }
  function bindRadioSettings() {
    openRNode = initRNode({ onSave: saveInterfaceDraft });
    $("interface-type").onchange = () => {
      const type = $("interface-type").value;
      const socket = [
        "TCPClientInterface",
        "TCPServerInterface",
        "BackboneInterface"
      ].includes(type);
      $("interface-host").hidden = !socket;
      $("interface-port").hidden = !socket;
      $("interface-host").placeholder = type === "TCPServerInterface" ? "Listen address (0.0.0.0 for all IPv4)" : "Hostname or IP";
      if (type === "TCPServerInterface" && !$("interface-host").value)
        $("interface-host").value = "0.0.0.0";
    };
    $("rnode-add").onclick = () => openRNode();
    initStations({
      onProfile: (station) => {
        const index = interfaceDrafts.findIndex(
          (item) => item.type === "RNodeInterface"
        );
        return openRNode(
          index < 0 ? null : interfaceDrafts[index],
          index < 0 ? null : index,
          station
        );
      }
    });
  }
  function bindDeliverySettings() {
    $("propagation-add").onclick = () => {
      const address = $("propagation-discovered").value;
      if (!address) return;
      const entries = $("propagation-servers").value.split(/[\s,;]+/).filter(Boolean);
      if (!entries.includes(address)) entries.push(address);
      $("propagation-servers").value = entries.join("\n");
    };
    $("propagation-sync").onclick = async () => {
      try {
        if (!model.active) throw new Error("Select an identity first");
        await api("messaging/sync", { owner: model.active.id });
        $("propagation-status").textContent = "Checking configured relay mailboxes\u2026";
      } catch (error) {
        $("propagation-status").textContent = error.message;
      }
    };
    $("announce-now").onclick = async () => {
      try {
        await api("identities/announce", {});
        showToast("Identity announces requested");
      } catch (error) {
        $("settings-error").textContent = error.message;
      }
    };
  }
  function bindInterfaceEditor() {
    $("interface-add").onclick = () => {
      const name = $("interface-name").value.trim();
      if (!name) return $("interface-name").focus();
      const type = $("interface-type").value;
      const socket = [
        "TCPClientInterface",
        "TCPServerInterface",
        "BackboneInterface"
      ].includes(type);
      const host = $("interface-host").value.trim();
      const port = Number($("interface-port").value);
      if (socket && (!host || !Number.isInteger(port) || port < 1 || port > 65535)) {
        $("settings-error").textContent = "Enter a host and TCP port from 1 to 65535.";
        return;
      }
      let options;
      try {
        options = JSON.parse($("interface-options").value || "{}");
        if (!options || Array.isArray(options) || typeof options !== "object")
          throw new Error();
      } catch {
        $("settings-error").textContent = "Advanced options must be a JSON object.";
        return;
      }
      const item = {
        name,
        type,
        options,
        host,
        port,
        enabled: true
      };
      saveInterfaceDraft(item, editingIndex);
      editingIndex = null;
      $("interface-add").textContent = "Add";
      $("interface-name").value = "";
      $("interface-host").value = "";
      $("interface-port").value = "4242";
      $("interface-options").value = "";
      $("settings-error").textContent = "";
    };
  }

  // ui/shell.js
  init_core();
  function renderWelcome(onCompose) {
    clearAttachmentPreviews();
    $("detail").innerHTML = `<div class="welcome">
    <h1>Messages</h1>
    <p class="muted">Choose a contact or start a conversation with an LXMF address.</p>
    <button class="primary" id="welcome-compose">+ New conversation</button>
    <div class="welcome-note"><div id="welcome-status" role="status"></div></div></div>`;
    $("welcome-compose").onclick = onCompose;
    updateWelcomeStatus();
  }
  function updateWelcomeStatus() {
    if (!$("welcome-status")) return;
    const phase = model.network.phase;
    $("welcome-status").textContent = phase === "running" ? "Reticulum is running." : phase === "starting" ? "Starting Reticulum\u2026" : "Open Connections to check your network.";
  }
  function renderAnnounceWelcome() {
    clearAttachmentPreviews();
    $("detail").innerHTML = `<div class="welcome">
    <h1>Network announces</h1>
    <p class="muted">Choose an announce to see who sent it and which services they offer.</p></div>`;
  }

  // ui/app.js
  var lastPollError = "";
  var pollTimer;
  var pollRunning = false;
  var announceClock;
  function syncAnnounceClock() {
    clearInterval(announceClock);
    if (!document.hidden && model.tab === "announces") {
      updateAnnounceTimes();
      announceClock = setInterval(updateAnnounceTimes, 1e3);
    }
  }
  function showTab(tab) {
    if (model.tab !== tab) clearAttachmentPreviews();
    if (model.tab === "groups" && tab !== "groups") leaveGroups();
    model.tab = tab;
    document.dispatchEvent(new Event("cixnet-tab-change"));
    syncAnnounceClock();
    $("detail").classList.toggle("hidden", ["browse", "groups"].includes(tab));
    $("browse-detail").classList.toggle("hidden", tab !== "browse");
    $("groups-detail").classList.toggle("hidden", tab !== "groups");
    model.conversation = null;
    $("search").value = "";
    document.querySelectorAll("[data-tab]").forEach(
      (button) => button.classList.toggle("active", button.dataset.tab === tab)
    );
    $("list-title").textContent = {
      contacts: "Messages",
      browse: "Browse",
      announces: "Announces",
      groups: "Groups"
    }[tab];
    $("compose").classList.toggle("hidden", tab !== "contacts");
    $("search").placeholder = {
      contacts: "Search contacts and messages",
      browse: "Search services",
      announces: "Filter announces",
      groups: "Search hubs and rooms"
    }[tab];
    $("search").setAttribute("aria-label", $("search").placeholder);
    document.querySelector(".app-body").classList.toggle("mobile-content", ["browse", "groups"].includes(tab));
    if (tab === "contacts") {
      renderWelcome(showCompose);
      renderConversations();
    } else if (tab === "browse") {
      renderBrowse();
    } else if (tab === "groups") {
      renderGroups().catch((error) => showToast(error.message));
    } else {
      renderAnnounceWelcome();
      renderAnnounces();
    }
  }
  function clearIdentityState() {
    model.messages = [];
    model.pinnedContacts = [];
    model.blockedContacts = [];
    model.chatPreferences = {};
    showContactUnread();
    model.appearances = {};
    model.peerNames = {};
    model.draftPeer = null;
    model.ownAddress = null;
  }
  async function selectIdentity(profile) {
    try {
      await ensureIdentityUnlocked(profile);
    } catch (error) {
      showToast(error.message);
      return;
    }
    model.active = profile;
    clearIdentityState();
    $("identity-screen").classList.add("hidden");
    $("client").classList.remove("hidden");
    syncIdentityUI();
    showTab("contacts");
    try {
      await activateMessaging(profile);
      if (model.active !== profile) return;
      await refreshHistory();
      if (model.active !== profile) return;
      renderConversations();
      const notification = (new URLSearchParams(location.hash.slice(1)).get("message") || "").match(/^([0-9a-f]{32}):([0-9a-f]{32})$/);
      if (notification && notification[1] === profile.id) {
        openConversation(notification[2]);
        history.replaceState(
          null,
          "",
          location.pathname + (model.accessKey ? "#client=" + model.accessKey : "")
        );
      }
    } catch (error) {
      showToast(`Messaging: ${error.message}`);
    }
  }
  async function poll() {
    if (pollRunning || document.hidden) return;
    pollRunning = true;
    clearTimeout(pollTimer);
    try {
      await refreshNetwork();
      renderUpdate(model.network.updates);
      if (model.active) {
        const owner = model.active.id;
        const protection = await api("identity/protection/status", { owner });
        if (model.active?.id !== owner) return;
        if (protection.locked) {
          await $("identity-switch").onclick();
          return;
        }
        const settingsOpen = $("settings-dialog").open;
        const historyVisible = model.tab === "contacts" && !settingsOpen || settingsOpen && !$("settings-panel-messages").hidden;
        if (historyVisible) await refreshHistory();
        else await refreshContactUnread();
        if (model.active?.id !== owner) return;
        if (model.tab !== "groups") await refreshGroupUnread();
        if (model.active?.id !== owner) return;
        if (model.tab === "contacts") {
          renderConversations();
          renderMessages();
          updateWelcomeStatus();
        } else if (model.tab === "announces") renderAnnounces();
        else if (model.tab === "browse") renderBrowseNodes();
        else if (model.tab === "groups") await renderGroups();
      }
      lastPollError = "";
    } catch (error) {
      $("connection-open").textContent = "Core unavailable";
      document.querySelector(".sidebar-footer").textContent = "Cannot reach the local client process";
      if (model.active && lastPollError !== error.message)
        showToast(error.message);
      lastPollError = error.message;
    } finally {
      pollRunning = false;
      if (!document.hidden) pollTimer = setTimeout(poll, 2e3);
    }
  }
  async function start() {
    initDialogs();
    initUpdates();
    initDownloads();
    initAbout();
    initProtection();
    bindNotificationLinks();
    bindNavigation2();
    bindIdentitySwitch();
    try {
      const state = await api("state");
      model.token = state.token;
      model.profiles = state.profiles;
      model.settings = state.settings;
      model.pairedPhone = state.paired_phone || null;
      if (model.pairedPhone) {
        for (const id of ["create-open", "import-open"]) {
          $(id).disabled = true;
          $(id).title = "Create or import identities on the phone";
        }
      }
      initPairing();
      await loadIcons();
      renderProfiles();
      if (/Android/.test(navigator.userAgent) && !new URLSearchParams(location.hash.slice(1)).has("message")) {
        const saved = readView(localStorage);
        const profile = model.profiles.find((item) => item.id === saved?.owner);
        if (profile) {
          await selectIdentity(profile);
          if (model.active?.id === profile.id) {
            showTab(saved.tab);
            if (saved.tab === "contacts" && saved.peer)
              openConversation(saved.peer);
          }
        }
      }
      initUserActivity(document, () => api("activity", {}));
      poll();
    } catch (error) {
      $("profiles").textContent = `Could not start the client: ${error.message}`;
      $("create-open").disabled = true;
      $("import-open").disabled = true;
    }
  }
  function bindNotificationLinks() {
    window.addEventListener("hashchange", async () => {
      const notification = (new URLSearchParams(location.hash.slice(1)).get("message") || "").match(/^([0-9a-f]{32}):([0-9a-f]{32})$/);
      if (!notification || !model.active) return;
      if (model.active.id === notification[1]) {
        showTab("contacts");
        openConversation(notification[2]);
        history.replaceState(
          null,
          "",
          location.pathname + (model.accessKey ? "#client=" + model.accessKey : "")
        );
      } else {
        await $("identity-switch").onclick();
        showToast("Select the identity for this message");
      }
    });
  }
  function bindNavigation2() {
    initIdentities({ onSelect: selectIdentity });
    initMessaging({
      onBack: () => showTab("contacts")
    });
    document.addEventListener("cixnet-back", (event) => {
      if (model.tab === "contacts" && model.conversation) {
        event.preventDefault();
        showTab("contacts");
      }
    });
    const onMessage2 = (address) => {
      showTab("contacts");
      openConversation(address);
    };
    initBrowser({ onMessage: onMessage2 });
    initAnnounces({
      onMessage: onMessage2,
      onDNS: (address) => {
        showTab("browse");
        renderDNS(address);
      }
    });
    document.addEventListener("cixnet-open-contact", (event) => {
      const owner = model.active?.id;
      showTab("announces");
      openContactAnnounce(event.detail, () => {
        if (model.active?.id === owner) onMessage2(event.detail);
      });
    });
    document.addEventListener("cixnet-open-node", (event) => {
      showTab("browse");
      openBrowserURL(
        event.detail.startsWith("nomadpl://") ? event.detail : `${event.detail}:/page/index.mu`
      );
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && /Android/.test(navigator.userAgent))
        saveView(localStorage, model);
      clearTimeout(pollTimer);
      syncAnnounceClock();
      if (!document.hidden) poll();
    });
    initSettings({ onManageIdentity: openIdentityManager });
    document.addEventListener("click", (event) => {
      const close = event.target.closest("[data-close]");
      if (close) close.closest("dialog").close();
    });
    document.querySelectorAll("[data-tab]").forEach((button) => {
      button.onclick = () => showTab(button.dataset.tab);
    });
    $("connection-open").onclick = () => showDialog("connection-dialog");
    $("search").oninput = () => {
      if (model.tab === "contacts") renderConversations();
      else if (model.tab === "announces") renderAnnounces();
      else if (model.tab === "browse") renderBrowseNodes();
      else if (model.tab === "groups")
        renderGroups().catch((error) => showToast(error.message));
    };
  }
  function bindIdentitySwitch() {
    $("identity-switch").onclick = async () => {
      try {
        localStorage.removeItem("cixnet-mobile-view");
      } catch {
      }
      if (model.active) {
        try {
          const { flushDrafts: flushDrafts2 } = await Promise.resolve().then(() => (init_saved_drafts(), saved_drafts_exports));
          await flushDrafts2();
          await api("identity/lock", { owner: model.active.id });
        } catch (error) {
          showToast(error.message);
          return;
        }
      }
      document.querySelectorAll("dialog[open]").forEach((dialog2) => dialog2.close());
      resetBrowser();
      resetGroups();
      clearMessageDraft();
      model.active = null;
      model.conversation = null;
      clearIdentityState();
      $("detail").replaceChildren();
      $("list-content").replaceChildren();
      $("client").classList.add("hidden");
      $("identity-screen").classList.remove("hidden");
      document.title = "ciXnet \xB7 Client";
      try {
        const state = await api("state");
        model.profiles = state.profiles;
        renderProfiles();
      } catch (error) {
        showToast(error.message);
      }
    };
  }
  start().catch((error) => {
    $("profiles").textContent = `Could not initialize the interface: ${error.message}`;
    $("create-open").disabled = true;
    $("import-open").disabled = true;
  });
})();
//# sourceMappingURL=client.js.map
