(function () {
  "use strict";

  var STORAGE_KEY = "manta-ph-cart-v2";
  var MESSENGER = "https://m.me/MantaPhilippines";
  var EMAIL = "mantasports.ph@gmail.com";
  var DISCLAIMER = "Payment and shipping are confirmed by our team in Messenger. No payment is taken on this site.";

  var items = load();
  var drawer = document.getElementById("order-drawer");
  var backdrop = document.getElementById("drawer-backdrop");
  var linesEl = document.getElementById("cart-lines");
  var emptyEl = document.getElementById("cart-empty");
  var subtotalEl = document.getElementById("cart-subtotal-value");
  var noteEl = document.getElementById("cart-note");
  var formError = document.getElementById("form-error");
  var toastEl = document.getElementById("cart-toast");
  var toastTimer;

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data : [];
    } catch (e) {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (e) {}
  }

  function peso(n) {
    return "₱" + Number(n).toLocaleString("en-PH");
  }

  function count() {
    return items.reduce(function (sum, line) {
      return sum + (line.qty || 0);
    }, 0);
  }

  function pricedSubtotal() {
    return items.reduce(function (sum, line) {
      if (line.price == null) return sum;
      return sum + line.price * line.qty;
    }, 0);
  }

  function hasRequestPrice() {
    return items.some(function (line) {
      return line.price == null;
    });
  }

  function updateBadge() {
    var n = count();
    document.querySelectorAll(".cart-count").forEach(function (el) {
      el.textContent = String(n);
      el.setAttribute("data-empty", n === 0 ? "true" : "false");
    });
    document.querySelectorAll(".js-open-cart").forEach(function (btn) {
      if (btn.classList.contains("cart-toggle")) {
        btn.setAttribute("aria-label", n ? "Order, " + n + " items" : "Order, empty");
      }
    });
  }

  function pressedButton(card) {
    return card.querySelector(".variants button[aria-pressed='true'], .prints button[aria-pressed='true'], .swatches button[aria-pressed='true']");
  }

  function selectedVariant(card) {
    var btn = pressedButton(card);
    var photo = card.querySelector(".card-photo");
    if (!btn) {
      return { id: "", label: "", thumb: photo ? photo.getAttribute("src") : "", available: true, size: "", color: "" };
    }
    var label = btn.getAttribute("data-variant") || "";
    var img = btn.querySelector("img");
    var thumb = (img && img.getAttribute("src")) || btn.getAttribute("data-full") || "";
    return {
      id: label,
      label: label,
      thumb: thumb,
      available: btn.getAttribute("data-available") !== "false",
      size: btn.getAttribute("data-size") || "",
      color: btn.getAttribute("data-color") || ""
    };
  }

  function selectedSize(card) {
    var btn = card.querySelector(".size-picker button[aria-pressed='true']");
    return btn ? (btn.getAttribute("data-size") || "") : "";
  }

  function cardQty(card) {
    var input = card.querySelector(".add-row .qty-input");
    var n = parseInt(input && input.value, 10);
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 99) n = 99;
    if (input) input.value = String(n);
    return n;
  }

  function syncAddButton(card) {
    var variant = selectedVariant(card);
    var btn = card.querySelector(".add-to-order");
    var note = card.querySelector(".coming-soon-note");
    if (!btn) return;
    if (!variant.available) {
      btn.disabled = true;
      btn.textContent = "Coming soon";
      if (note) note.hidden = false;
    } else {
      btn.disabled = false;
      btn.textContent = "Add to order";
      if (note) note.hidden = true;
    }
  }

  function applyPhoto(card, btn) {
    var photo = card.querySelector(".card-photo");
    var media = card.querySelector(".card-media");
    if (photo) {
      photo.src = btn.getAttribute("data-full");
      var label = btn.getAttribute("aria-label") || btn.getAttribute("data-variant") || "";
      if (label) photo.alt = "MANTA " + label.replace(/^View\s+/i, "");
    }
    if (media) {
      var fit = btn.getAttribute("data-media") || "photo";
      media.classList.toggle("is-photo", fit === "photo");
    }
  }

  function addFromCard(card) {
    var variant = selectedVariant(card);
    if (!variant.available) {
      showToast("This option is coming soon.");
      return;
    }
    var sizePicker = card.querySelector(".size-picker");
    var sizeErr = card.querySelector(".size-error");
    var size = variant.size || selectedSize(card);
    if (sizePicker && !size) {
      if (sizeErr) sizeErr.hidden = false;
      sizePicker.classList.add("needs-size");
      showToast("Please choose a size.");
      return;
    }
    if (sizeErr) sizeErr.hidden = true;
    if (sizePicker) sizePicker.classList.remove("needs-size");

    var id = card.getAttribute("data-id");
    var name = card.getAttribute("data-name");
    var priceAttr = card.getAttribute("data-price");
    var price = priceAttr === "" || priceAttr == null ? null : parseInt(priceAttr, 10);
    if (priceAttr !== "" && priceAttr != null && !isFinite(price)) return;
    var qty = cardQty(card);
    var label = variant.label || "";
    if (size && label.indexOf(size) === -1) {
      label = label ? (label + " — " + size) : size;
    }
    var key = id + "::" + (variant.id || "") + "::" + size;
    var existing = items.find(function (line) { return line.key === key; });
    if (existing) {
      existing.qty = Math.min(99, existing.qty + qty);
    } else {
      items.push({
        key: key,
        id: id,
        name: name,
        variant: label,
        price: isFinite(price) ? price : null,
        qty: qty,
        thumb: variant.thumb || (card.querySelector(".card-photo") || {}).getAttribute("src") || ""
      });
    }
    save();
    render();
    openDrawer();
    showToast(name + " added to your order.");
  }

  function setQty(key, qty) {
    var line = items.find(function (item) { return item.key === key; });
    if (!line) return;
    if (qty < 1) {
      items = items.filter(function (item) { return item.key !== key; });
    } else {
      line.qty = Math.min(99, qty);
    }
    save();
    render();
  }

  function removeLine(key) {
    items = items.filter(function (item) { return item.key !== key; });
    save();
    render();
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function render() {
    updateBadge();
    if (!linesEl) return;
    if (!items.length) {
      linesEl.innerHTML = "";
      if (emptyEl) emptyEl.hidden = false;
    } else {
      if (emptyEl) emptyEl.hidden = true;
      linesEl.innerHTML = items.map(function (line) {
        var priceHtml = line.price == null
          ? '<p class="cart-line-price is-ask">Price on request</p>'
          : '<p class="cart-line-price">' + peso(line.price * line.qty) + "</p>";
        var meta = [];
        if (line.variant) meta.push(escapeHtml(line.variant));
        if (line.price != null) meta.push(peso(line.price) + " each");
        return (
          '<li class="cart-line" data-key="' + escapeHtml(line.key) + '">' +
            '<img src="' + escapeHtml(line.thumb) + '" width="320" height="320" alt="">' +
            "<div>" +
              '<p class="cart-line-name">' + escapeHtml(line.name) + "</p>" +
              (meta.length ? '<p class="cart-line-meta">' + meta.join(" · ") + "</p>" : "") +
              priceHtml +
              '<div class="qty" style="margin-top:0.45rem">' +
                '<button type="button" class="qty-btn" data-line-qty="-1" aria-label="Decrease quantity">−</button>' +
                '<input class="qty-input" type="number" min="1" max="99" value="' + line.qty + '" inputmode="numeric" aria-label="Quantity">' +
                '<button type="button" class="qty-btn" data-line-qty="1" aria-label="Increase quantity">+</button>' +
              "</div>" +
            "</div>" +
            '<button type="button" class="line-remove">Remove</button>' +
          "</li>"
        );
      }).join("");
    }
    if (subtotalEl) subtotalEl.textContent = peso(pricedSubtotal());
    if (noteEl) noteEl.hidden = !hasRequestPrice();
  }

  function openDrawer() {
    if (!drawer) return;
    drawer.classList.add("is-open");
    if (backdrop) backdrop.classList.add("is-open");
    document.body.classList.add("drawer-open");
    document.querySelectorAll(".js-open-cart").forEach(function (btn) {
      btn.setAttribute("aria-expanded", "true");
    });
    var closeBtn = document.getElementById("drawer-close");
    if (closeBtn) closeBtn.focus();
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove("is-open");
    if (backdrop) backdrop.classList.remove("is-open");
    document.body.classList.remove("drawer-open");
    document.querySelectorAll(".js-open-cart").forEach(function (btn) {
      btn.setAttribute("aria-expanded", "false");
    });
  }

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("is-on");
    }, 4200);
  }

  function fieldValue(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || "").trim() : "";
  }

  function validate() {
    var name = fieldValue("order-name");
    var city = fieldValue("order-city");
    var contact = fieldValue("order-contact");
    document.querySelectorAll(".order-form label").forEach(function (label) {
      label.classList.remove("field-error");
    });
    var missing = [];
    if (!name) missing.push("order-name");
    if (!city) missing.push("order-city");
    if (!contact) missing.push("order-contact");
    missing.forEach(function (id) {
      var input = document.getElementById(id);
      if (input && input.parentElement) input.parentElement.classList.add("field-error");
    });
    if (!items.length) {
      if (formError) {
        formError.hidden = false;
        formError.textContent = "Add at least one item to your order first.";
      }
      return false;
    }
    if (missing.length) {
      if (formError) {
        formError.hidden = false;
        formError.textContent = "Please enter your name, city or province, and contact number.";
      }
      return false;
    }
    if (formError) {
      formError.hidden = true;
      formError.textContent = "";
    }
    return true;
  }

  function buildSummary() {
    var lines = [];
    lines.push("MANTA PH order request");
    lines.push("");
    lines.push("Name: " + fieldValue("order-name"));
    lines.push("City/province: " + fieldValue("order-city"));
    lines.push("Contact number: " + fieldValue("order-contact"));
    lines.push("");
    lines.push("Items:");
    items.forEach(function (line, i) {
      var bit = (i + 1) + ". " + line.name;
      if (line.variant) bit += " — " + line.variant;
      bit += " × " + line.qty;
      bit += line.price == null ? " — Price on request" : " — " + peso(line.price) + " each (" + peso(line.price * line.qty) + ")";
      lines.push(bit);
    });
    lines.push("");
    var sub = pricedSubtotal();
    if (hasRequestPrice()) {
      lines.push("Subtotal (priced items): " + peso(sub));
      lines.push("Some items are priced on request and are not included in the subtotal.");
    } else {
      lines.push("Subtotal: " + peso(sub));
    }
    lines.push("");
    lines.push(DISCLAIMER);
    return lines.join("\n");
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(area);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }).catch(function () {
        return fallbackCopy(text);
      });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function sendMessenger() {
    if (!validate()) return;
    var text = buildSummary();
    copyText(text).then(function (ok) {
      if (ok) showToast("Copied. Paste this in Messenger if it doesn't appear.");
      else showToast("Paste this in Messenger if it doesn't appear.");
    });
    window.open(MESSENGER + "?text=" + encodeURIComponent(text), "_blank", "noopener,noreferrer");
  }

  function sendEmail() {
    if (!validate()) return;
    var text = buildSummary();
    var subject = "MANTA PH order request — " + fieldValue("order-name");
    window.location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(text);
  }

  document.addEventListener("click", function (event) {
    var openBtn = event.target.closest(".js-open-cart");
    if (openBtn) {
      event.preventDefault();
      openDrawer();
      return;
    }
    if (event.target.closest("#drawer-close") || event.target === backdrop) {
      closeDrawer();
      return;
    }

    var choice = event.target.closest("button[data-full]");
    if (choice) {
      var group = choice.closest(".variants, .prints, .swatches");
      var card = choice.closest(".card");
      if (group && card) {
        applyPhoto(card, choice);
        group.querySelectorAll("button[data-full]").forEach(function (b) {
          b.setAttribute("aria-pressed", b === choice ? "true" : "false");
        });
        syncAddButton(card);
      }
      return;
    }

    var sizeBtn = event.target.closest(".size-picker button[data-size]");
    if (sizeBtn) {
      var picker = sizeBtn.closest(".size-picker");
      var sizeCard = sizeBtn.closest(".card");
      picker.querySelectorAll("button[data-size]").forEach(function (b) {
        b.setAttribute("aria-pressed", b === sizeBtn ? "true" : "false");
      });
      picker.classList.remove("needs-size");
      var err = sizeCard && sizeCard.querySelector(".size-error");
      if (err) err.hidden = true;
      return;
    }

    var addBtn = event.target.closest(".add-to-order");
    if (addBtn) {
      var addCard = addBtn.closest(".card");
      if (addCard) addFromCard(addCard);
      return;
    }

    var qtyBtn = event.target.closest(".qty-btn");
    if (qtyBtn) {
      var delta = parseInt(qtyBtn.getAttribute("data-qty") || qtyBtn.getAttribute("data-line-qty") || "0", 10);
      var line = qtyBtn.closest(".cart-line");
      if (line) {
        var key = line.getAttribute("data-key");
        var current = items.find(function (item) { return item.key === key; });
        if (current) setQty(key, current.qty + delta);
      } else {
        var wrap = qtyBtn.closest(".qty");
        var input = wrap && wrap.querySelector(".qty-input");
        if (input) {
          var next = (parseInt(input.value, 10) || 1) + delta;
          if (next < 1) next = 1;
          if (next > 99) next = 99;
          input.value = String(next);
        }
      }
      return;
    }

    var removeBtn = event.target.closest(".line-remove");
    if (removeBtn) {
      var row = removeBtn.closest(".cart-line");
      if (row) removeLine(row.getAttribute("data-key"));
    }
  });

  document.addEventListener("change", function (event) {
    var input = event.target;
    if (!input.classList || !input.classList.contains("qty-input")) return;
    var line = input.closest(".cart-line");
    var n = parseInt(input.value, 10);
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 99) n = 99;
    input.value = String(n);
    if (line) setQty(line.getAttribute("data-key"), n);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && drawer && drawer.classList.contains("is-open")) {
      closeDrawer();
    }
  });

  var messengerBtn = document.getElementById("send-messenger");
  var emailBtn = document.getElementById("send-email");
  if (messengerBtn) messengerBtn.addEventListener("click", sendMessenger);
  if (emailBtn) emailBtn.addEventListener("click", sendEmail);

  document.querySelectorAll(".card").forEach(syncAddButton);
  render();
})();
