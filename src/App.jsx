import React, { useEffect, useMemo, useState } from "react";

const DEFAULT_DISCORD_WEBHOOK =
  "https://discord.com/api/webhooks/1482603771635699712/_y7ad1AHf0kz-KCy4B-0UBJALmKVboz3gtpdPCKySkuDF_XY4WLtPUPExIIwC_rZXp7I";

const WINDOW_24H = 24 * 60 * 60 * 1000;

const ITEM_CATALOG = [
  { id: "repair-kit", name: "Repair Kit", price: 950 },
  { id: "cleaning-kit", name: "Cleaning Kit", price: 350 },
];

const styles = {
  page: {
    minHeight: "100vh",
    background: "#000",
    color: "#fff",
    padding: 24,
    fontFamily: "Arial, sans-serif",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: 24,
  },
  card: {
    background: "#000",
    border: "1px solid #facc15",
    borderRadius: 16,
    padding: 20,
    boxShadow: "0 0 0 1px rgba(250,204,21,0.2)",
  },
  title: {
    margin: "0 0 20px 0",
    fontSize: 24,
    fontWeight: 700,
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid #facc15",
    background: "#000",
    color: "#fff",
    borderRadius: 8,
    padding: "10px 12px",
    outline: "none",
  },
  divider: {
    height: 1,
    background: "#facc15",
    margin: "4px 0",
  },
  itemRow: {
    display: "grid",
    gridTemplateColumns: "24px 1fr 110px",
    gap: 12,
    alignItems: "center",
    border: "1px solid rgba(250,204,21,0.3)",
    borderRadius: 10,
    padding: 12,
  },
  totalBox: {
    background: "#facc15",
    color: "#000",
    padding: 12,
    borderRadius: 10,
    fontWeight: 700,
  },
  button: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    border: "none",
    background: "#facc15",
    color: "#000",
    borderRadius: 10,
    padding: "12px 16px",
    fontWeight: 700,
    cursor: "pointer",
  },
  status: {
    color: "#fde047",
    margin: 0,
  },
  badge: {
    display: "inline-block",
    background: "#facc15",
    color: "#000",
    padding: "6px 10px",
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 700,
  },
  saleCard: {
    border: "1px solid #facc15",
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  smallBox: {
    border: "1px solid #facc15",
    borderRadius: 10,
    padding: 12,
    background: "#111",
  },
  deleteButton: {
    background: "transparent",
    color: "#fff",
    border: "none",
    cursor: "pointer",
    fontSize: 18,
  },
};

const currency = (value) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(Number(value || 0));

function createInitialSelection() {
  return ITEM_CATALOG.reduce((acc, item) => {
    acc[item.id] = { selected: false, quantity: 0 };
    return acc;
  }, {});
}

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function getRepairHistory() {
  return readJsonStorage("repair_history", {});
}

function setRepairHistory(history) {
  localStorage.setItem("repair_history", JSON.stringify(history));
}

function pruneRepairHistory(history, now = Date.now()) {
  const next = { ...history };

  Object.keys(next).forEach((customerId) => {
    next[customerId] = (next[customerId] || []).filter((entry) => now - entry.time < WINDOW_24H);
    if (!next[customerId].length) delete next[customerId];
  });

  return next;
}

function getRepairCountLast24h(customerId, now = Date.now()) {
  if (!customerId) return 0;

  const history = pruneRepairHistory(getRepairHistory(), now);
  setRepairHistory(history);

  return (history[customerId] || []).reduce((sum, entry) => sum + Number(entry.qty || 0), 0);
}

function addRepairPurchase(customerId, qty, now = Date.now()) {
  if (!customerId || qty <= 0) return;

  const history = pruneRepairHistory(getRepairHistory(), now);
  const current = history[customerId] || [];
  history[customerId] = [...current, { qty: Number(qty), time: now }];
  setRepairHistory(history);
}

function getCooldownRemainingMs(customerId, now = Date.now()) {
  if (!customerId) return 0;

  const history = pruneRepairHistory(getRepairHistory(), now);
  setRepairHistory(history);

  const entries = history[customerId] || [];
  if (!entries.length) return 0;

  const totalQty = entries.reduce((sum, entry) => sum + Number(entry.qty || 0), 0);
  if (totalQty < 3) return 0;

  const oldestRelevantTime = Math.min(...entries.map((entry) => entry.time));
  return Math.max(0, oldestRelevantTime + WINDOW_24H - now);
}

function formatRemainingTime(ms) {
  if (ms <= 0) return "00:00:00";

  const totalSeconds = Math.ceil(ms / 1000);
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

function runTests() {
  const initial = createInitialSelection();
  console.assert(initial["repair-kit"].quantity === 0, "repair-kit should start at 0");
  console.assert(initial["cleaning-kit"].selected === false, "cleaning-kit should start unselected");
  console.assert(formatRemainingTime(3661000) === "01:01:01", "timer formatting should be hh:mm:ss");
  console.assert(currency(950) === "$950", "currency should format whole dollars");
}

export default function App() {
  const [form, setForm] = useState({
    customerName: "",
    customerId: "",
    mechanicName: "",
    mechanicId: "",
  });
  const [items, setItems] = useState(() => createInitialSelection());
  const [sales, setSales] = useState([]);
  const [status, setStatus] = useState("");
  const [cooldownRemainingMs, setCooldownRemainingMs] = useState(0);

  useEffect(() => {
    runTests();
    setSales(readJsonStorage("sales", []));
  }, []);

  useEffect(() => {
    localStorage.setItem("sales", JSON.stringify(sales));
  }, [sales]);

  useEffect(() => {
    if (!form.customerId) {
      setCooldownRemainingMs(0);
      return;
    }

    const updateCooldown = () => {
      setCooldownRemainingMs(getCooldownRemainingMs(form.customerId));
    };

    updateCooldown();
    const intervalId = window.setInterval(updateCooldown, 1000);
    return () => window.clearInterval(intervalId);
  }, [form.customerId, sales]);

  const selectedItems = useMemo(() => {
    return ITEM_CATALOG.map((item) => {
      const state = items[item.id] || { selected: false, quantity: 0 };
      const quantity = Number(state.quantity || 0);
      if (!state.selected || quantity <= 0) return null;
      return {
        ...item,
        quantity,
        subtotal: quantity * item.price,
      };
    }).filter(Boolean);
  }, [items]);

  const total = selectedItems.reduce((sum, item) => sum + item.subtotal, 0);
  const selectedRepairQty = selectedItems.find((item) => item.id === "repair-kit")?.quantity || 0;
  const repairLast24h = form.customerId ? getRepairCountLast24h(form.customerId) : 0;
  const projectedRepairTotal = repairLast24h + selectedRepairQty;
  const willHitRepairCooldown = selectedRepairQty > 0 && projectedRepairTotal > 3;
  const totalValue = sales.reduce((sum, sale) => sum + Number(sale.total || 0), 0);

  const updateFormField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const toggleItem = (id, checked) => {
    setItems((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        selected: Boolean(checked),
        quantity: checked ? Math.max(1, Number(prev[id]?.quantity || 0)) : 0,
      },
    }));
  };

  const updateQty = (id, value) => {
    const quantity = Math.max(0, Number(value || 0));
    setItems((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        quantity,
        selected: quantity > 0,
      },
    }));
  };

  const reset = () => {
    setForm({ customerName: "", customerId: "", mechanicName: "", mechanicId: "" });
    setItems(createInitialSelection());
  };

  const sendLog = async (sale) => {
    const description = sale.items.map((item) => `• ${item.name} x${item.quantity}`).join("\n");

    await fetch(DEFAULT_DISCORD_WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [
          {
            title: "Nova venda",
            description,
            color: 16776960,
            fields: [
              { name: "Nome", value: sale.customerName, inline: true },
              { name: "ID", value: sale.customerId, inline: true },
              { name: "Mecânico", value: sale.mechanicName, inline: true },
              { name: "ID do Mecânico", value: sale.mechanicId, inline: true },
              { name: "Total", value: currency(sale.total), inline: false },
            ],
          },
        ],
      }),
    });
  };

  const register = async () => {
    if (!form.customerId || !form.customerName || !form.mechanicName || !form.mechanicId) {
      setStatus("Preencha tudo.");
      return;
    }

    if (!selectedItems.length) {
      setStatus("Selecione itens.");
      return;
    }

    if (repairLast24h + selectedRepairQty > 3) {
      const remaining = getCooldownRemainingMs(form.customerId);
      setCooldownRemainingMs(remaining);
      setStatus(`Este ID excedeu o limite de 3 Repair Kits em 24h. Libera em ${formatRemainingTime(remaining)}.`);
      return;
    }

    const sale = {
      id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      ...form,
      items: selectedItems,
      total,
      createdAt: Date.now(),
    };

    setSales((prev) => [sale, ...prev]);

    if (selectedRepairQty > 0) {
      addRepairPurchase(form.customerId, selectedRepairQty);
    }

    try {
      await sendLog(sale);
      setStatus("Venda registrada.");
    } catch {
      setStatus("Venda registrada, mas houve falha no webhook.");
    }

    setCooldownRemainingMs(getCooldownRemainingMs(form.customerId));
    reset();
  };

  const deleteSale = (saleId) => {
    setSales((prev) => prev.filter((sale) => sale.id !== saleId));
  };

  return (
    <div style={styles.page}>
      <div style={styles.grid}>
        <section style={styles.card}>
          <h1 style={styles.title}>🔧 Registrar Venda</h1>

          <div style={{ display: "grid", gap: 16 }}>
            <input
              style={styles.input}
              placeholder="Nome"
              value={form.customerName}
              onChange={(e) => updateFormField("customerName", e.target.value)}
            />
            <input
              style={styles.input}
              placeholder="ID"
              value={form.customerId}
              onChange={(e) => updateFormField("customerId", e.target.value)}
            />
            <input
              style={styles.input}
              placeholder="Mecânico"
              value={form.mechanicName}
              onChange={(e) => updateFormField("mechanicName", e.target.value)}
            />
            <input
              style={styles.input}
              placeholder="ID Mecânico"
              value={form.mechanicId}
              onChange={(e) => updateFormField("mechanicId", e.target.value)}
            />

            <div style={styles.divider} />
            <h3 style={{ margin: 0 }}>Itens</h3>

            <div style={{ display: "grid", gap: 12 }}>
              {ITEM_CATALOG.map((item) => (
                <div key={item.id} style={styles.itemRow}>
                  <input
                    type="checkbox"
                    checked={Boolean(items[item.id]?.selected)}
                    onChange={(e) => toggleItem(item.id, e.target.checked)}
                  />
                  <span>
                    {item.name} ({currency(item.price)})
                  </span>
                  <input
                    style={styles.input}
                    type="number"
                    min="0"
                    value={items[item.id]?.quantity ?? 0}
                    onChange={(e) => updateQty(item.id, e.target.value)}
                  />
                </div>
              ))}
            </div>

            <div style={styles.divider} />

            {form.customerId && repairLast24h > 0 && (
              <div style={styles.smallBox}>
                <p style={{ margin: 0 }}>
                  Repair Kits comprados nas últimas 24h: <strong style={{ color: "#fde047" }}>{repairLast24h}/3</strong>
                </p>
                {cooldownRemainingMs > 0 && repairLast24h >= 3 && (
                  <p style={{ margin: "8px 0 0 0", color: "#fde047", fontWeight: 700 }}>
                    Cooldown visual: {formatRemainingTime(cooldownRemainingMs)}
                  </p>
                )}
                {willHitRepairCooldown && (
                  <p style={{ margin: "8px 0 0 0", color: "#fde047" }}>
                    Esta venda excede o limite de 3 Repair Kits em 24h.
                  </p>
                )}
              </div>
            )}

            <div style={styles.totalBox}>Total: {currency(total)}</div>

            <button type="button" style={styles.button} onClick={register}>
              Registrar
            </button>

            {status ? <p style={styles.status}>{status}</p> : null}
          </div>
        </section>

        <section style={styles.card}>
          <h2 style={styles.title}>📋 Relatório</h2>

          <div style={{ lineHeight: 1.7 }}>
            <p style={{ margin: 0 }}>Total vendas: {sales.length}</p>
            <p style={{ margin: 0 }}>Total valor: {currency(totalValue)}</p>
          </div>

          <div style={{ marginTop: 16, maxHeight: 420, overflowY: "auto", paddingRight: 4 }}>
            {sales.map((sale) => (
              <div key={sale.id} style={styles.saleCard}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
                  <span style={styles.badge}>{sale.customerName}</span>
                  <button type="button" onClick={() => deleteSale(sale.id)} style={styles.deleteButton}>
                    ✕
                  </button>
                </div>

                <div style={{ fontSize: 14, lineHeight: 1.6 }}>
                  <p style={{ margin: 0 }}>ID: {sale.customerId}</p>
                  <p style={{ margin: 0 }}>Mecânico: {sale.mechanicName}</p>
                  <p style={{ margin: 0 }}>ID Mecânico: {sale.mechanicId}</p>
                  {sale.items.map((item) => (
                    <div key={`${sale.id}-${item.id}`}>
                      {item.name} x{item.quantity}
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 8, fontWeight: 700 }}>{currency(sale.total)}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
