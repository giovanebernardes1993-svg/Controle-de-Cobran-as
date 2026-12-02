(() => {
  "use strict";

  const STORAGE_KEY = "controleCobrancasEscritorio_v1";
  const $ = (id) => document.getElementById(id);

  const today = () => {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  };

  const currentYear = () => today().slice(0, 4);
  const currentMonth = () => today().slice(0, 7);
  const round = (value) => Math.round((Number(value) || 0) * 100) / 100;

  const money = (value) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(Number(value) || 0);

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (character) => {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return entities[character];
    });

  const formatDate = (value) =>
    value ? String(value).split("-").reverse().join("/") : "—";

  const createId = () =>
    window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  let projects = [];
  let selectedYear = currentYear();
  let expandedProjectId = "";
  let receiptInfo = null;
  let driveHandle = null;
  let driveRemembered = false;
  let driveWriteQueue = Promise.resolve();

  const exampleProjects = [
    {
      name: "Projeto estrutural residencial",
      client: "Cliente Exemplo A",
      area: 200,
      pricePerM2: 74,
      contractDay: 4,
      received: 6000,
    },
    {
      name: "Laudo de inspeção predial",
      client: "Cliente Exemplo B",
      area: 100,
      pricePerM2: 92,
      contractDay: 8,
      received: 2500,
    },
    {
      name: "Projeto de reforma comercial",
      client: "Cliente Exemplo C",
      area: 250,
      pricePerM2: 106,
      contractDay: 11,
      received: 26500,
    },
    {
      name: "Inspeção técnica de cobertura",
      client: "Cliente Exemplo D",
      area: 100,
      pricePerM2: 68,
      contractDay: 17,
      received: 0,
    },
    {
      name: "Projeto de instalações",
      client: "Cliente Exemplo E",
      area: 200,
      pricePerM2: 62,
      contractDay: 23,
      received: 6500,
    },
  ].map((item, index) => {
    const amount = item.received;
    const day = String(item.contractDay).padStart(2, "0");

    return {
      id: `exemplo-${index + 1}`,
      name: item.name,
      client: item.client,
      date: `${currentMonth()}-${day}`,
      area: item.area,
      pricePerM2: item.pricePerM2,
      total: round(item.area * item.pricePerM2),
      evertonPercent: 70,
      giovanePercent: 30,
      isExample: true,
      payments: amount
        ? [
            {
              id: createId(),
              date: today(),
              amount,
              evertonAmount: round(amount * 0.7),
              giovaneAmount: round(amount * 0.3),
              by: "Equipe administrativa",
              description: "Pagamento registrado",
            },
          ]
        : [],
      externalPayments: [],
    };
  });

  const evertonPercent = (project) =>
    Number(project.evertonPercent ?? 70);

  const giovanePercent = (project) =>
    Number(project.giovanePercent ?? 30);

  const received = (project) =>
    (project.payments || []).reduce(
      (total, payment) => total + Number(payment.amount || 0),
      0
    );

  const externalTotal = (project)=>
    (project.externalPayments || []).reduce(
      (total, payment) => total + Number(payment.amount || 0),
      0
    );

  const divisionBase = (project) =>
    Math.max(0, round(Number(project.total || 0) - externalTotal(project)));

  const receivedEverton = (project) =>
    (project.payments || []).reduce(
      (total, payment) =>
        total +
        Number(
          payment.evertonAmount ??
            round(Number(payment.amount || 0) * evertonPercent(project) / 100)
        ),
      0
    );

  const receivedGiovane = (project) =>
    (project.payments || []).reduce(
      (total, payment) =>
        total +
        Number(
          payment.giovaneAmount ??
            round(Number(payment.amount || 0) * giovanePercent(project) / 100)
        ),
      0
    );

  const contractedEverton = (project) =>
    round(divisionBase(project) * evertonPercent(project) / 100);

  const contractedGiovane = (project) =>
    round(divisionBase(project) * giovanePercent(project) / 100);

  const openBalance = (project) =>
    Math.max(0, round(Number(project.total || 0) - received(project)));

  const openEverton = (project) =>
    Math.max(
      0,
      round(contractedEverton(project) - receivedEverton(project))
    );

  const openGiovane = (project) =>
    Math.max(
      0,
      round(contractedGiovane(project) - receivedGiovane(project))
    );

  const projectStatus = (project) => {
    if (received(project) >= Number(project.total || 0) - 0.005) {
      return "paid";
    }
    return received(project) > 0 ? "partial" : "open";
  };

  const statusLabel = (status) => {
    if (status === "paid") return "Pago";
    if (status === "partial") return "Parcial";
    return "Em aberto";
  };

  function cleanProject(project) {
    const everton = Math.max(
      0,
      Math.min(100, Number(project.evertonPercent ?? 70))
    );
    const giovane = Math.max(
      0,
      Math.min(100, Number(project.giovanePercent ?? 30))
    );

    const area = Math.max(0, Number(project.area) || 0);
    const pricePerM2 = Math.max(0, Number(project.pricePerM2) || 0);
    const total =
      Number(project.total) ||
      round(area * pricePerM2);

    const payments = Array.isArray(project.payments)
      ? project.payments
          .filter((payment) => payment && Number(payment.amount) > 0)
          .map((payment) => {
            const amount =
              Number(payment.amount) ||
              round(
                Number(payment.evertonAmount || 0) +
                  Number(payment.giovaneAmount || 0)
              );

            return {
              ...payment,
              id: String(payment.id || createId()),
              amount,
              evertonAmount:
                payment.evertonAmount == null
                  ? round(amount * everton / 100)
                  : Number(payment.evertonAmount),
              giovaneAmount:
                payment.giovaneAmount == null
                  ? round(amount * giovane / 100)
                  : Number(payment.giovaneAmount),
            };
          })
      : [];

    const externalPayments = Array.isArray(project.externalPayments)
      ? project.externalPayments
          .filter(
            (payment) => payment && Number(payment.amount) > 0
          )
          .map((payment) => ({
            ...payment,
            id: String(payment.id || createId()),
            amount: Number(payment.amount),
          }))
      : [];

    return {
      id: String(project.id || createId()),
      name: String(project.name || "Projeto"),
      client: String(project.client || "Cliente"),
      date: String(project.date || today()),
      area,
      pricePerM2,
      total: Math.max(0, total),
      evertonPercent: everton,
      giovanePercent: giovane,
      payments,
      externalPayments,
      ...(project.isExample ? { isExample: true } : {}),
    };
  }

  function showDriveStatus(message, kind = "attention") {
    const status = $("driveStatus");
    if (!status) return;

    status.textContent = message;
    status.className = `drive-status ${kind}`;
  }

  function showWarning(message) {
    const warning = $("warningMessage");
    if (!warning) return;

    warning.textContent = message || "";
    warning.style.display = message ? "block" : "none";
  }

  function setStorageWarning(message) {
    let warning = $("storageWarning");

    if (!warning) {
      const container = document.querySelector(".save-copy");
      if (!container) return;

      warning = document.createElement("p");
      warning.id = "storageWarning";
      warning.className = "warning";
      container.appendChild(warning);
    }

    warning.textContent = message || "";
    warning.style.display = message ? "block" : "none";
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
      setStorageWarning("");
      return true;
    } catch (error) {
      setStorageWarning(
        "O navegador não conseguiu salvar os dados localmente. Baixe um backup antes de fechar esta página."
      );
      return false;
    }
  }

  async function openHandleDatabase() {
    if (!window.indexedDB) {
      throw new Error("Este navegador não permite memorizar o arquivo.");
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open("controleCobrancasDriveHandles", 1);

      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("handles")) {
          request.result.createObjectStore("handles");
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error || new Error("Falha ao abrir o armazenamento."));
    });
  }

  async function storeDriveHandle(handle) {
    const database = await openHandleDatabase();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction("handles", "readwrite");
      transaction.objectStore("handles").put(handle, "dadosCobrancas");

      transaction.oncomplete = () => {
        database.close();
        resolve();
      };

      transaction.onerror = () => {
        const error = transaction.error;
        database.close();
        reject(error || new Error("Falha ao memorizar o arquivo."));
      };
    });
  }

  async function getStoredDriveHandle() {
    const database = await openHandleDatabase();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction("handles", "readonly");
      const request = transaction
        .objectStore("handles")
        .get("dadosCobrancas");

      request.onsuccess = () => {
        const handle = request.result || null;
        database.close();
        resolve(handle);
      };

      request.onerror = () => {
        const error = request.error;
        database.close();
        reject(error || new Error("Falha ao recuperar o arquivo."));
      };
    });
  }

  function saveToDriveQueue() {
    if (!driveHandle) return;

    const snapshot = JSON.stringify(
      {
        version: 2,
        updatedAt: new Date().toISOString(),
        projects,
      },
      null,
      2
    );

    driveWriteQueue = driveWriteQueue
      .catch(() => {})
      .then(async () => {
        const handle = driveHandle;
        if (!handle) return;

        const permission = await handle.queryPermission({
          mode: "readwrite",
        });

        if (permission !== "granted") {
          showDriveStatus(
            `O navegador precisa de autorização para gravar em ${handle.name}. Clique em “Vincular arquivo no Drive” para autorizar novamente.`,
            "attention"
          );
          return;
        }

        const writable = await handle.createWritable();
        await writable.write(snapshot);
        await writable.close();

        showDriveStatus(
          `Salvo automaticamente em ${handle.name}.${driveRemembered ? "" : " O navegador não conseguiu memorizar o arquivo para a próxima abertura."}`,
          "success"
        );
      })
      .catch((error) => {
        showDriveStatus(
          `Falha ao salvar no arquivo: ${error.message || "verifique a permissão e tente novamente."}`,
          "error"
        );
      });
  }

  function saveData() {
    saveLocal();
    saveToDriveQueue();
  }

  function parseProjectFile(text) {
    if (!String(text || "").trim()) return null;

    const data = JSON.parse(text);
    const list = Array.isArray(data) ? data : data?.projects;

    if (
      !Array.isArray(list) ||
      !list.every(
        (project) =>
          project &&
          typeof project.name === "string" &&
          typeof project.client === "string" &&
          project.date &&
          Number.isFinite(Number(project.total))
      )
    ) {
      throw new Error("O arquivo não contém uma lista válida de projetos.");
    }

    return list.map(cleanProject);
  }

  async function activateDriveFile(handle) {
    const file = await handle.getFile();
    const incomingProjects = parseProjectFile(await file.text());

    driveHandle = handle;

    try {
      await storeDriveHandle(handle);
      driveRemembered = true;
    } catch (error) {
      driveRemembered = false;
    }

    if (incomingProjects) {
      projects = incomingProjects;
      saveLocal();
      render();

      showDriveStatus(
        `Arquivo conectado: ${handle.name}. Os dados foram carregados e as próximas alterações serão salvas automaticamente.`,
        "success"
      );
    } else {
      saveLocal();
      showDriveStatus(
        `Arquivo conectado: ${handle.name}. Gravando os dados atuais pela primeira vez.`,
        "attention"
      );
      saveToDriveQueue();
    }
  }

  async function restoreDriveFile() {
    try {
      const handle = await getStoredDriveHandle();
      if (!handle) return;

      driveHandle = handle;
      driveRemembered = true;

      const permission = await handle.queryPermission({
        mode: "readwrite",
      });

      if (permission === "granted") {
        await activateDriveFile(handle);
      } else {
        showDriveStatus(
          `Arquivo lembrado: ${handle.name}. Clique em “Vincular arquivo no Drive” para autorizar novamente.`,
          "attention"
        );
      }
    } catch (error) {
      driveHandle = null;
      showDriveStatus(
        "Não foi possível reutilizar o arquivo lembrado. Clique em “Vincular arquivo no Drive” para escolhê-lo novamente.",
        "error"
      );
    }
  }

  async function connectDriveFile() {
    if (typeof window.showSaveFilePicker !== "function") {
      showDriveStatus(
        "A seleção direta de arquivos funciona no Chrome ou Edge. Abra o sistema em um desses navegadores e tente novamente.",
        "error"
      );
      return;
    }

    if (driveHandle) {
      try {
        let permission = await driveHandle.queryPermission({
          mode: "readwrite",
        });

        if (permission !== "granted") {
          permission = await driveHandle.requestPermission({
            mode: "readwrite",
          });
        }

        if (permission === "granted") {
          await activateDriveFile(driveHandle);
          return;
        }
      } catch (error) {
        driveHandle = null;
      }
    }

    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: "dados-controle-cobrancas.json",
        types: [
          {
            description: "Arquivo de dados JSON",
            accept: {
              "application/json": [".json"],
            },
          },
        ],
      });

      const permission = await handle.requestPermission({
        mode: "readwrite",
      });

      if (permission !== "granted") {
        showDriveStatus(
          "A autorização não foi concedida. Tente novamente e permita o acesso ao arquivo.",
          "attention"
        );
        return;
      }

      await activateDriveFile(handle);
    } catch (error) {
      if (error?.name === "AbortError") return;

      showDriveStatus(
        `Não foi possível conectar o arquivo: ${error.message || "verifique a permissão do navegador e tente novamente."}`,
        "error"
      );
    }
  }

  function loadData() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);

      if (stored === null) {
        projects = exampleProjects.map(cleanProject);
        saveLocal();
      } else {
        const parsed = JSON.parse(stored);
        if (!Array.isArray(parsed)) throw new Error("Dados inválidos");
        projects = parsed.map(cleanProject);
      }
    } catch (error) {
      projects = exampleProjects.map(cleanProject);
      setStorageWarning(
        "Não foi possível ler os dados salvos. Os projetos de exemplo foram carregados."
      );
    }
  }

  function getFilteredProjects() {
    const searchTerm = $("searchInput")
      .value.trim()
      .toLocaleLowerCase("pt-BR");

    const filter = $("statusFilter").value;

    return projects
      .filter((project) => {
        const matchesYear =
          selectedYear === "all" ||
          project.date.slice(0, 4) === selectedYear;

        const searchableText = `${project.name} ${project.client}`
          .toLocaleLowerCase("pt-BR");

        const matchesSearch =
          !searchTerm || searchableText.includes(searchTerm);

        const status = projectStatus(project);
        const matchesStatus =
          filter === "all" ||
          (filter === "unpaid" && status !== "paid") ||
          filter === status;

        return matchesYear && matchesSearch && matchesStatus;
      })
      .sort(
        (a, b) =>
          a.name.localeCompare(b.name, "pt-BR", {
            sensitivity: "base",
          }) ||
          a.client.localeCompare(b.client, "pt-BR", {
            sensitivity: "base",
          })
      );
  }

  function renderProjectDetails(project) {
    const expenses = [...(project.externalPayments || [])].sort((a, b) =>
      (b.date || "").localeCompare(a.date || "")
    );

    const payments = [...(project.payments || [])].sort((a, b) =>
      (b.date || "").localeCompare(a.date || "")
    );

    const cards = [
      ["Área do projeto", `${project.area} m²`],
      ["Valor por m²", money(project.pricePerM2)],
      ["Contrato total", money(project.total)],
      ["Serviços externos", money(externalTotal(project))],
      ["Base para divisão", money(divisionBase(project))],
      [`Everton · ${evertonPercent(project)}%`, money(contractedEverton(project))],
      [`Giovane · ${giovanePercent(project)}%`, money(contractedGiovane(project))],
      ["Recebido do cliente", money(received(project))],
      ["Em aberto do cliente", money(openBalance(project))],
      [
        "Everton recebido / em aberto",
        `${money(receivedEverton(project))} / ${money(openEverton(project))}`,
      ],
      [
        "Giovane recebido / em aberto",
        `${money(receivedGiovane(project))} / ${money(openGiovane(project))}`,
      ],
    ];

    const expenseRows = expenses.length
      ? `
        <div class="table-wrap">
          <table class="history-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Serviço</th>
                <th>Fornecedor</th>
                <th>Valor</th>
                <th>Cadastrado por</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              ${expenses
                .map(
                  (expense) => `
                    <tr>
                      <td>${formatDate(expense.date)}</td>
                      <td>${escapeHTML(expense.description)}</td>
                      <td>${escapeHTML(expense.supplier || "—")}</td>
                      <td>${money(expense.amount)}</td>
                      <td>${escapeHTML(expense.by || "—")}</td>
                      <td>
                        <button
                          class="btn small danger"
                          type="button"
                          data-action="delete-expense"
data-id="${escapeHTML(project.id)}"
                          data-payment-id="${escapeHTML(expense.id)}"
                        >Excluir</button>
                      </td>
                    </tr>
                  `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `
      : `<div class="no-payments">Nenhum serviço externo registrado.</div>`;

    const paymentRows = payments.length
      ? `
        <div class="table-wrap">
          <table class="history-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Cadastrado por</th>
                <th>Total</th>
                <th>Everton</th>
                <th>Giovane</th>
                <th>Editado em</th>
                <th>Editado por</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              ${payments
                .map(
                  (payment) => `
                    <tr>
                      <td>${formatDate(payment.date)}</td>
                      <td>${escapeHTML(payment.description || "—")}</td>
                      <td>${escapeHTML(payment.by || "—")}</td>
                      <td>${money(payment.amount)}</td>
                      <td>${money(payment.evertonAmount)}</td>
                      <td>${money(payment.giovaneAmount)}</td>
                      <td>${payment.editedAt ? formatDate(payment.editedAt) : "—"}</td>
                      <td>${escapeHTML(payment.editedBy || "—")}</td>
                      <td>
                        <div class="row-actions">
                          <button
                            class="btn small soft"
                            type="button"
                            data-action="receipt"
                            data-id="${escapeHTML(project.id)}"
                            data-payment-id="${escapeHTML(payment.id)}"
                          >Recibo</button>
                          <button
                            class="btn small"
                            type="button"
                            data-action="edit-payment"
                            data-id="${escapeHTML(project.id)}"
                            data-payment-id="${escapeHTML(payment.id)}"
                          >Editar</button>
                        </div>
                      </td>
                    </tr>
                  `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `
      : `<div class="no-payments">Nenhum pagamento registrado.</div>`;

    return `
      <tr class="detail-row">
        <td colspan="9">
          <div class="detail-grid">
            ${cards
              .map(
                ([title, value]) => `
                  <div class="detail-card">
                    <small>${escapeHTML(title)}</small>
                    <strong>${escapeHTML(value)}</strong>
                  </div>
                `
              )
              .join("")}
          </div>
          <h3 class="detail-title">Serviços externos</h3>
          ${expenseRows}
          <h3 class="detail-title">Histórico de pagamentos</h3>
          ${paymentRows}
        </td>
      </tr>
    `;
  }

  function render() {
    const years = [
      ...new Set([
        currentYear(),
        ...projects
          .map((project) => project.date.slice(0, 4))
          .filter(Boolean),
      ]),
    ].sort().reverse();

    $("yearFilters").innerHTML = [
      ["all", "Todos os anos"],
      ...years.map((year) => [year, year]),
    ]
      .map(
        ([value, text]) => `
          <button
            type="button"
            class="year ${selectedYear === value ? "active" : ""}"
            data-year="${escapeHTML(value)}"
          >${escapeHTML(text)}</button>
        `
      )
      .join("");

    $("yearFilters")
      .querySelectorAll("[data-year]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          selectedYear = button.dataset.year;
          render();
        });
      });

    const summaryProjects = projects.filter(
      (project) =>
        selectedYear === "all" ||
        project.date.slice(0, 4) === selectedYear
    );

    const sum = (callback) =>
      summaryProjects.reduce(
        (total, project) => total + callback(project),
        0
      );

    $("totalContracted").textContent = money(sum((project) => project.total));
    $("totalBase").textContent = money(sum(divisionBase));
    $("totalReceived").textContent = money(sum(received));
    $("totalOpen").textContent = money(sum(openBalance));
    $("totalEverton").textContent = money(sum(receivedEverton));
    $("totalGiovane").textContent = money(sum(receivedGiovane));

    const rows = getFilteredProjects();

    $("projectCount").textContent =
      `${rows.length} projeto${rows.length === 1 ? "" : "s"}`;

    $("emptyMessage").hidden = rows.length > 0;

    $("projectRows").innerHTML = rows
      .map((project) => {
        const status = projectStatus(project);
        const expanded = expandedProjectId === project.id;

        return `
          <tr class="project-row">
            <td>
              <button
                type="button"
                class="project-name"
                data-action="toggle"
                data-id="${escapeHTML(project.id)}"
              >${escapeHTML(project.name)} ${expanded ? "▴" : "▾"}</button>
              <span class="client">${escapeHTML(project.client)}</span>
            </td>
            <td>${formatDate(project.date)}</td>
            <td>${project.area} m² × ${money(project.pricePerM2)}</td>
            <td>${money(project.total)}</td>
            <td>${money(externalTotal(project))}</td>
            <td>
              ${money(received(project))}
              <span class="submoney">de ${money(project.total)}</span>
            </td>
            <td>${money(openBalance(project))}</td>
            <td><span class="badge ${status}">${statusLabel(status)}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn small soft" type="button" data-action="pay" data-id="${escapeHTML(project.id)}">＋ Receber</button>
                <button class="btn small" type="button" data-action="external" data-id="${escapeHTML(project.id)}">− Serviço externo</button>
                <button class="btn small" type="button" data-action="edit" data-id="${escapeHTML(project.id)}">Editar</button>
                <button class="btn small danger" type="button" data-action="delete" data-id="${escapeHTML(project.id)}">Excluir</button>
              </div>
            </td>
          </tr>
          ${expanded ? renderProjectDetails(project) : ""}
        `;
      })
      .join("");

    $("projectRows")
      .querySelectorAll("[data-action]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          handleProjectAction(
            button.dataset.action,
            button.dataset.id,
            button.dataset.paymentId
          );
        });
      });
  }

  function showModal(id) {
    const modal = $(id);
    modal.hidden = false;
    modal.classList.add("show");
  }

  function closeAllModals() {
    document.querySelectorAll(".overlay").forEach((modal) => {
      modal.classList.remove("show");
      modal.hidden = true;
    });
  }

  function calculateProjectTotal() {
    const area = Number($("projectArea").value);
    const price = Number($("projectPricePerM2").value);
    const total = round(area * price);

    $("projectTotal").value = money(total);

    const preview = $("projectSplitPreview");
    const everton = Number($("evertonPercent").value || 0);
    const giovane = Number($("giovanePercent").value || 0);

    preview.innerHTML = `
      <span>Everton: ${money(total * everton / 100)}</span>
      <span>Giovane: ${money(total * giovane / 100)}</span>
    `;
  }

  function openProjectForm(projectId = "") {
    const project = projects.find((item) => item.id === projectId);

    $("projectForm").reset();
    $("projectId").value = project?.id || "";
    $("projectModalTitle").textContent = project ? "Editar projeto" : "Novo projeto";
    $("projectName").value = project?.name || "";
    $("projectClient").value = project?.client || "";
    $("projectDate").value = project?.date || today();
    $("projectArea").value = project?.area || "";
    $("projectPricePerM2").value = project?.pricePerM2 || "";
    $("evertonPercent").value = project ? evertonPercent(project) : 70;
    $("giovanePercent").value = project ? giovanePercent(project) : 30;

    calculateProjectTotal();
    showModal("projectOverlay");
  }

  function ensurePaymentAuditFields() {
    if ($("paymentEditedBy")) return;

    const grid = $("paymentForm").querySelector(".form-grid");
    const audit = document.createElement("div");

    audit.className = "form-field full hidden";
    audit.id = "paymentEditAudit";
    audit.innerHTML = `
      <div class="form-grid">
        <div class="form-field">
          <label for="paymentEditedAt">Data da edição</label>
          <input class="form-control" id="paymentEditedAt" type="date">
        </div>
        <div class="form-field">
          <label for="paymentEditedBy">Editado por</label>
          <input class="form-control" id="paymentEditedBy" maxlength="100">
        </div>
      </div>
    `;

    const preview = $("paymentPreview").closest(".form-field");
    grid.insertBefore(audit, preview);
  }

  function updatePaymentPreview() {
    const project = projects.find(
      (item) => item.id === $("paymentProjectId").value
    );

    const total =
      Number($("paymentEvertonAmount").value || 0) +
      Number($("paymentGiovaneAmount").value || 0);

    $("paymentPreview").innerHTML = `
      <span>Total deste recebimento: ${money(total)}</span>
      <span>${project ? `Saldo atual: ${money(openBalance(project))}` : ""}</span>
    `;
  }

  function ensureReceiptFields() {
    const grid = $("receiptForm").querySelector(".form-grid");

    if (!$("receiptCustomer")) {
      const field = document.createElement("div");
      field.className = "form-field full";
      field.innerHTML = `
        <label for="receiptCustomer">Nome do cliente</label>
        <input class="form-control" id="receiptCustomer" maxlength="120" required>
      `;
      grid.insertBefore(field, $("receiptDocument").closest(".form-field"));
    }

    if (!$("receiptState")) {
      const field = document.createElement("div");
      field.className = "form-field";
      field.innerHTML = `
        <label for="receiptState">Estado (UF)</label>
        <select class="form-control" id="receiptState" required>
          <option value="AC">AC</option>
          <option value="AL">AL</option>
          <option value="AP">AP</option>
          <option value="AM">AM</option>
          <option value="BA">BA</option>
          <option value="CE">CE</option>
          <option value="DF">DF</option>
          <option value="ES">ES</option>
          <option value="GO">GO</option>
          <option value="MA">MA</option>
          <option value="MT">MT</option>
          <option value="MS">MS</option>
          <option value="MG">MG</option>
          <option value="PA">PA</option>
          <option value="PB">PB</option>
          <option value="PR">PR</option>
          <option value="PE">PE</option>
          <option value="PI">PI</option>
          <option value="RJ">RJ</option>
          <option value="RN">RN</option>
          <option value="RS">RS</option>
          <option value="RO">RO</option>
          <option value="RR">RR</option>
          <option value="SC">SC</option>
          <option value="SP">SP</option>
          <option value="SE">SE</option>
          <option value="TO">TO</option>
        </select>
      `;
      const cityField = $("receiptCity")?.closest(".form-field");
      if (cityField) {
        cityField.after(field);
      } else {
        grid.appendChild(field);
      }
    }

    if (!$("receiptReference")) {
      const field = document.createElement("div");
      field.className = "form-field full";
      field.innerHTML = `
        <label for="receiptReference">Referente a</label>
        <input class="form-control" id="receiptReference" maxlength="180" required>
      `;
      grid.appendChild(field);
    }

    if (!$("receiptMethod")) {
      const field = document.createElement("div");
      field.className = "form-field";
      field.innerHTML = `
        <label for="receiptMethod">Forma de pagamento</label>
        <select class="form-control" id="receiptMethod" required>
          <option value="">Selecione</option>
          <option>PIX</option>
          <option>Dinheiro</option>
          <option>Boleto</option>
          <option>Cartão de crédito</option>
          <option>Cartão de débito</option>
          <option>Cheque</option>
        </select>
      `;
      grid.appendChild(field);
    }

    if (!$("receiptSummary")) {
      const summary = document.createElement("div");
      summary.className = "form-field full";
      summary.innerHTML = `<div class="split-preview" id="receiptSummary"></div>`;
      grid.insertBefore(summary, grid.firstElementChild);
    }
  }

  function openPaymentForm(project, payment = null) {
    ensurePaymentAuditFields();
    $("paymentForm").reset();

    $("paymentProjectId").value = project.id;
    $("paymentId").value = payment?.id || "";
    $("paymentProjectLabel").textContent =
      `${project.name} · ${project.client}`;

    $("paymentDate").value = payment?.date || today();
    $("paymentBy").value = payment?.by || "";
    $("paymentBy").readOnly = Boolean(payment);
    $("paymentDescription").value = payment?.description || "";
    $("paymentEvertonAmount").value =
      payment?.evertonAmount ?? 0;
    $("paymentGiovaneAmount").value =
      payment?.giovaneAmount ?? 0;

    $("paymentModalTitle").textContent = payment
      ? "Editar recebimento"
      : "Registrar recebimento";

    const paymentSubmit =
      $("paymentSubmit") ||
      $("paymentForm").querySelector('button[type="submit"]');

    if (paymentSubmit) {
      paymentSubmit.textContent = payment
        ? "Salvar edição"
        : "Salvar recebimento";
    }

    $("paymentEditAudit").classList.toggle("hidden", !payment);

    if (payment) {
      $("paymentEditedAt").value = today();
      $("paymentEditedBy").value = payment.editedBy || "";
    }

    updatePaymentPreview();
    showModal("paymentOverlay");
  }

  function openExternalForm(project) {
    $("externalForm").reset();
    $("externalProjectId").value = project.id;
    $("externalProjectLabel").textContent =
      `${project.name} · ${project.client}`;
    $("externalDate").value = today();
    $("externalPreview").textContent =
      `Base atual para divisão: ${money(divisionBase(project))}`;

    showModal("externalOverlay");
  }

  function openReceiptForm(project, payment) {
    ensureReceiptFields();

    receiptInfo = { project, payment };

    $("receiptForm").reset();
    $("receiptProfessional").value = "giovane";
    $("receiptCustomer").value = project.client;
    $("receiptDocument").value = "";
    $("receiptCity").value = "";
    $("receiptState").value = "RS";
    $("receiptMethod").value = "";
    $("receiptReference").value =
      payment.description || project.name;

    $("receiptSummary").innerHTML = `
      <span>${escapeHTML(project.name)}<br>${escapeHTML(project.client)} · ${formatDate(payment.date)}</span>
      <strong>${money(payment.amount)}</strong>
    `;

    showModal("receiptOverlay");
  }

  function handleProjectAction(action, projectId, paymentId) {
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;

    if (action === "toggle") {
      expandedProjectId =
        expandedProjectId === projectId ? "" : projectId;
      render();
      return;
    }

    if (action === "edit") {
      openProjectForm(projectId);
      return;
    }

    if (action === "delete") {
      const confirmed = confirm(
        `Excluir “${project.name}” e todo o histórico dele?`
      );

      if (confirmed) {
        projects = projects.filter((item) => item.id !== projectId);
        saveData();
        render();
      }
      return;
    }

    if (action === "pay") {
      openPaymentForm(project);
      return;
    }

    if (action === "edit-payment") {
      const payment = project.payments.find(
        (item) => item.id === paymentId
      );
      if (payment) openPaymentForm(project, payment);
      return;
    }

    if (action === "external") {
      openExternalForm(project);
      return;
    }

    if (action === "delete-expense") {
      const confirmed = confirm("Excluir este serviço externo?");

      if (confirmed) {
        project.externalPayments = project.externalPayments.filter(
          (item) => item.id !== paymentId
        );
        saveData();
        render();
      }
      return;
    }

    if (action === "receipt") {
      const payment = project.payments.find(
        (item) => item.id === paymentId
      );
      if (payment) openReceiptForm(project, payment);
    }
  }

  function formatDocument(value) {
    const digits = String(value || "").replace(/\D/g, "").slice(0, 14);

    if (digits.length > 11) {
      return digits
        .replace(/^(\d{2})(\d)/, "$1.$2")
        .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
        .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3/$4")
        .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
    }

    return digits
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }

  function numberToWords(value) {
    const cents = Math.round(Number(value) * 100);
    const reais = Math.floor(cents / 100);
    const centavos = cents % 100;

    const units = [
      "zero",
      "um",
      "dois",
      "três",
      "quatro",
      "cinco",
      "seis",
      "sete",
      "oito",
      "nove",
      "dez",
      "onze",
      "doze",
      "treze",
      "catorze",
      "quinze",
      "dezesseis",
      "dezessete",
      "dezoito",
      "dezenove",
    ];

    const tens = [
      "",
      "",
      "vinte",
      "trinta",
      "quarenta",
      "cinquenta",
      "sessenta",
      "setenta",
      "oitenta",
      "noventa",
    ];

    const hundreds = [
      "",
      "cento",
      "duzentos",
      "trezentos",
      "quatrocentos",
      "quinhentos",
      "seiscentos",
      "setecentos",
      "oitocentos",
      "novecentos",
    ];

    function underThousand(number) {
      if (!number) return "";
      if (number === 100) return "cem";
      if (number < 20) return units[number];

      if (number < 100) {
        return (
          tens[Math.floor(number / 10)] +
          (number % 10 ? ` e ${units[number % 10]}` : "")
        );
      }

      return (
        hundreds[Math.floor(number / 100)] +
        (number % 100 ? ` e ${underThousand(number % 100)}` : "")
      );
    }

    function integerToWords(number) {
      if (!number) return "zero";

      const parts = [];
      const millions = Math.floor(number / 1000000);
      const thousands = Math.floor((number % 1000000) / 1000);
      const remainder = number % 1000;

      if (millions) {
        parts.push(
          `${underThousand(millions)} ${
            millions === 1 ? "milhão" : "milhões"
          }`
        );
      }

      if (thousands) {
        parts.push(
          thousands === 1
            ? "mil"
            : `${underThousand(thousands)} mil`
        );
      }

      if (remainder) {
        parts.push(underThousand(remainder));
      }

      return parts.join(" e ");
    }

    return (
      `${integerToWords(reais)} ${reais === 1 ? "real" : "reais"}` +
      (centavos
        ? ` e ${integerToWords(centavos)} ${
            centavos === 1 ? "centavo" : "centavos"
          }`
        : "")
    );
  }

  function downloadFile(blob, filename) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportBackup() {
    const backup = {
      version: 2,
      exportedAt: new Date().toISOString(),
      projects,
    };

    downloadFile(
      new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      }),
      `backup-cobrancas-${today()}.json`
    );
  }

  function importBackupFile(file) {
    const reader = new FileReader();

    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || ""));
        const incoming = Array.isArray(data) ? data : data?.projects;

        if (
          !Array.isArray(incoming) ||
          !incoming.every(
            (project) =>
              project &&
              typeof project.name === "string" &&
              typeof project.client === "string" &&
              project.date &&
              Number.isFinite(Number(project.total))
          )
        ) {
          throw new Error("O arquivo não contém projetos válidos.");
        }

        const confirmed = confirm(
          `Substituir os dados atuais por ${incoming.length} projetos do backup?`
        );

        if (!confirmed) return;

        projects = incoming.map(cleanProject);
        selectedYear = "all";
        expandedProjectId = "";
        saveData();
        render();
        alert("Backup importado com sucesso.");
      } catch (error) {
        alert("Não foi possível importar este backup JSON.");
      } finally {
        $("backupFileInput").value = "";
      }
    };

    reader.onerror = () => {
      alert("Não foi possível ler o arquivo selecionado.");
      $("backupFileInput").value = "";
    };

    reader.readAsText(file);
  }

  function exportCSV() {
    const headers = [
      "Projeto",
      "Cliente",
      "Data contratada",
      "Área m²",
      "Valor por m²",
      "Valor contratado",
      "Serviços externos",
      "Base para divisão",
      "Percentual Everton",
      "Valor contratado Everton",
      "Percentual Giovane",
      "Valor contratado Giovane",
      "Total recebido",
      "Em aberto",
      "Recebido Everton",
      "Em aberto Everton",
      "Recebido Giovane",
      "Em aberto Giovane",
      "Situação",
    ];

    const rows = getFilteredProjects().map((project) => [
      project.name,
      project.client,
      project.date,
      project.area,
      project.pricePerM2,
      project.total,
      externalTotal(project),
      divisionBase(project),
      `${evertonPercent(project)}%`,
      contractedEverton(project),
      `${giovanePercent(project)}%`,
      contractedGiovane(project),
      received(project),
      openBalance(project),
      receivedEverton(project),
      openEverton(project),
      receivedGiovane(project),
      openGiovane(project),
      statusLabel(projectStatus(project)),
    ]);

    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(";")
      )
      .join("\r\n");

    downloadFile(
      new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8",
      }),
      `cobrancas-${selectedYear}.csv`
    );
  }

  function exportPDF() {
    const rows = getFilteredProjects();
    const popup = window.open("", "_blank");

    if (!popup) {
      alert("Permita pop-ups para esta página e tente exportar o relatório novamente.");
      return;
    }

    const sum = (callback) =>
      rows.reduce((total, project) => total + callback(project), 0);

    const tableRows = rows
      .map(
        (project) => `
          <tr>
            <td>
              <strong>${escapeHTML(project.name)}</strong>
              <small>${escapeHTML(project.client)} · ${formatDate(project.date)}</small>
            </td>
            <td>${project.area} m²<br>${money(project.pricePerM2)}/m²</td>
            <td>${money(project.total)}</td>
            <td>${money(received(project))}</td>
            <td>${money(openBalance(project))}</td>
            <td>
              ${money(receivedEverton(project))}
              <small>Em aberto: ${money(openEverton(project))}</small>
            </td>
            <td>
              ${money(receivedGiovane(project))}
              <small>Em aberto: ${money(openGiovane(project))}</small>
            </td>
            <td>${statusLabel(projectStatus(project))}</td>
          </tr>
        `
      )
      .join("");

    const period =
      selectedYear === "all" ? "Todos os anos" : selectedYear;

    popup.document.open();
    popup.document.write(`
      <!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Relatório de cobranças</title>
          <style>
            * { box-sizing: border-box; }
            body {
              margin: 0;
              padding: 24px;
              color: #202322;
              font: 11px/1.45 Arial, sans-serif;
            }
            header { margin-bottom: 18px; }
            h1 { margin: 0; font-size: 23px; }
            header p { margin: 5px 0; color: #747a78; }
            .actions { margin-bottom: 12px; text-align: right; }
            button {
              padding: 9px 13px;
              color: #fff;
              background: #252b29;
              border: 0;
              border-radius: 6px;
              cursor: pointer;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              font-size: 9px;
            }
            th {
              padding: 8px 6px;
              color: #fff;
              background: #252b29;
              text-align: left;
            }
            td {
              padding: 7px 6px;
              border-bottom: 1px solid #ddd;
              vertical-align: top;
            }
            td small {
              display: block;
              margin-top: 3px;
              color: #747a78;
              font-size: 8px;
            }
            .total td {
              background: #f1f2f2;
              border-top: 2px solid #252b29;
              font-weight: bold;
            }
            @page { size: A4 landscape; margin: 12mm; }
            @media print {
              body { padding: 0; }
              .actions { display: none; }
              table { font-size: 8px; }
              th, td { padding: 5px; }
            }
          </style>
        </head>
        <body>
          <header>
            <h1>Relatório de cobranças</h1>
            <p>Período: ${escapeHTML(period)} · ${rows.length} projeto(s)</p>
          </header>

          <div class="actions">
            <button type="button" onclick="window.print()">Imprimir / salvar em PDF</button>
          </div>

          <table>
            <thead>
              <tr>
                <th>Projeto / cliente</th>
                <th>Área / valor por m²</th>
                <th>Valor contratado</th>
                <th>Recebido</th>
                <th>Em aberto</th>
                <th>Arq. Everton</th>
                <th>Eng. Giovane</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
              <tr class="total">
                <td>Total</td>
                <td></td>
                <td>${money(sum((project) => project.total))}</td>
                <td>${money(sum(received))}</td>
                <td>${money(sum(openBalance))}</td>
                <td>
                  ${money(sum(receivedEverton))}
                  <small>Em aberto: ${money(sum(openEverton))}</small>
                </td>
                <td>
                  ${money(sum(receivedGiovane))}
                  <small>Em aberto: ${money(sum(openGiovane))}</small>
                </td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </body>
      </html>
    `);
    popup.document.close();
    popup.focus();
  }

  function generateReceipt() {
    if (!receiptInfo) return;

    const { project, payment } = receiptInfo;
    const documentNumber = $("receiptDocument").value;
    const digits = documentNumber.replace(/\D/g, "");

    if (digits.length !== 11 && digits.length !== 14) {
      alert("Informe um CPF com 11 dígitos ou um CNPJ com 14 dígitos.");
      $("receiptDocument").focus();
      return;
    }

    const signer =
      $("receiptProfessional").value === "giovane"
        ? ["Giovane S. Bernardes", "CREA/RS 260812"]
        : ["Everton L. Nunes da Silva", "CAU A58180-1"];

    const customer = $("receiptCustomer").value.trim();
    const method = $("receiptMethod").value;
    const reference = $("receiptReference").value.trim();
    const city = $("receiptCity").value.trim();
    const state = $("receiptState").value;
    const popup = window.open("", "_blank");

    if (!popup) {
      alert("Permita pop-ups para abrir o recibo.");
      return;
    }

    popup.document.open();
    popup.document.write(`
      <!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Recibo de pagamento</title>
          <style>
            * { box-sizing: border-box; }
            body {
              padding: 30px;
              color: #222;
              font: 16px/1.7 Arial, sans-serif;
            }
            .actions {
              max-width: 760px;
              margin: 0 auto 12px;
              text-align: right;
            }
            .actions button {
              padding: 10px 14px;
              cursor: pointer;
            }
            .sheet {
              max-width: 760px;
              margin: 20px auto;
              padding: 44px 50px;
              border: 2px solid #222;
              outline: 1px solid #555;
              outline-offset: -9px;
            }
            .heading {
              text-align: center;
              font-size: 13px;
              letter-spacing: 2px;
              text-transform: uppercase;
            }
            h1 {
              margin: 24px 0;
              text-align: center;
              font: bold 29px Georgia, serif;
            }
            .receipt-text {
              font-size: 17px;
              line-height: 2;
            }
            .signature {
              width: 70%;
              margin: 70px auto 0;
              padding-top: 8px;
              border-top: 1px solid #555;
              text-align: center;
            }
            @page { size: A4; margin: 18mm; }
            @media print {
              body { padding: 0; }
              .sheet { margin: 0 auto; }
              .actions { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="actions">
          </div>
          <main class="sheet">
            <h1>RECIBO</h1>
            <p class="receipt-text">
              Eu, <strong>${escapeHTML(signer[0])}</strong>, declaro ter recebido
              a quantia de <strong>${money(payment.amount)} (${escapeHTML(numberToWords(payment.amount))})</strong>
              de <strong>${escapeHTML(customer)}</strong>, portador(a) do CPF/CNPJ
              <strong>${escapeHTML(documentNumber)}</strong>, referente a
              <strong>${escapeHTML(reference)}</strong>.
            </p>
            <p>
              Forma de pagamento: <strong>${escapeHTML(method)}</strong><br>
              Data do pagamento: <strong>${formatDate(payment.date)}</strong>
              ${city ? `<br>Cidade: <strong>${escapeHTML(city)} ${escapeHTML(state)}</strong>` : ""}
            </p>
            <div class="signature">
              <strong>Assinatura</strong><br>
              ${escapeHTML(signer[0])} · ${escapeHTML(signer[1])}
            </div>
          </main>
        </body>
      </html>
    `);
    popup.document.close();
    popup.focus();

    closeAllModals();
    receiptInfo = null;
  }

  $("projectArea").addEventListener("input", calculateProjectTotal);
  $("projectPricePerM2").addEventListener("input", calculateProjectTotal);
  $("evertonPercent").addEventListener("input", calculateProjectTotal);
  $("giovanePercent").addEventListener("input", calculateProjectTotal);

  $("paymentEvertonAmount").addEventListener("input", updatePaymentPreview);
  $("paymentGiovaneAmount").addEventListener("input", updatePaymentPreview);

  $("projectForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const id = $("projectId").value;
    const oldProject = projects.find((project) => project.id === id);
    const area = Number($("projectArea").value);
    const pricePerM2 = Number($("projectPricePerM2").value);
    const everton = Number($("evertonPercent").value);
    const giovane = Number($("giovanePercent").value);
    const total = round(area * pricePerM2);

    if (
      total <= 0 ||
      Math.abs(everton + giovane - 100) > 0.001 ||
      everton < 0 ||
      giovane < 0 ||
      everton > 100 ||
      giovane > 100
    ) {
      alert("Informe área e valores válidos. Os percentuais devem somar 100%.");
      return;
    }

    const project = {
      id: id || createId(),
      name: $("projectName").value.trim(),
      client: $("projectClient").value.trim(),
      date: $("projectDate").value,
      area,
      pricePerM2,
      total,
      evertonPercent: everton,
      giovanePercent: giovane,
      payments: oldProject?.payments || [],
      externalPayments: oldProject?.externalPayments || [],
    };

    if (oldProject) {
      projects = projects.map((item) => (item.id === id ? project : item));
    } else {
      projects.push(project);
    }

    saveData();
    closeAllModals();
    render();
  });

  $("paymentForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const project = projects.find(
      (item) => item.id === $("paymentProjectId").value
    );
    if (!project) return;

    const paymentId = $("paymentId").value;
    const oldPayment = paymentId
      ? project.payments.find((item) => item.id === paymentId)
      : null;

    const everton = round($("paymentEvertonAmount").value);
    const giovane = round($("paymentGiovaneAmount").value);
    const amount = round(everton + giovane);
    const availableBalance = round(
      openBalance(project) + (oldPayment?.amount || 0)
    );

    if (amount <= 0 || amount > availableBalance + 0.005) {
      alert("Informe valores positivos que não ultrapassem o saldo em aberto.");
      return;
    }

    if (oldPayment) {
      const editedBy = $("paymentEditedBy").value.trim();

      if (!editedBy) {
        alert("Informe quem editou o pagamento.");
        $("paymentEditedBy").focus();
        return;
      }

      Object.assign(oldPayment, {
        date: $("paymentDate").value,
        amount,
        evertonAmount: everton,
        giovaneAmount: giovane,
        description:
          $("paymentDescription").value.trim() || "Pagamento",
        editedAt: $("paymentEditedAt").value || today(),
        editedBy,
      });
    } else {
      project.payments.push({
        id: createId(),
        date: $("paymentDate").value,
        amount,
        evertonAmount: everton,
        giovaneAmount: giovane,
        by: $("paymentBy").value.trim(),
        description:
          $("paymentDescription").value.trim() || "Pagamento",
      });
    }

    delete project.isExample;
    saveData();
    closeAllModals();
    expandedProjectId = project.id;
    render();
  });

  $("externalForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const project = projects.find(
      (item) => item.id === $("externalProjectId").value
    );
    if (!project) return;

    const amount = round($("externalAmount").value);

    if (amount <= 0 || amount > divisionBase(project) + 0.005) {
      alert("O valor deve ser positivo e não pode exceder a base disponível para divisão.");
      return;
    }

    project.externalPayments.push({
      id: createId(),
      date: $("externalDate").value,
      amount,
      description: $("externalDescription").value.trim(),
      supplier: $("externalSupplier").value.trim(),
      by: $("externalBy").value.trim(),
    });

    delete project.isExample;
    saveData();
    closeAllModals();
    expandedProjectId = project.id;
    render();
  });

  $("receiptDocument").addEventListener("input", (event) => {
    event.target.value = formatDocument(event.target.value);
  });

  $("receiptForm").addEventListener("submit", (event) => {
    event.preventDefault();
    generateReceipt();
  });

  $("searchInput").addEventListener("input", render);
  $("statusFilter").addEventListener("change", render);

  $("newProjectBtn").addEventListener("click", () => openProjectForm());
  $("backupBtn").addEventListener("click", exportBackup);
  $("importBtn").addEventListener("click", () => $("backupFileInput").click());
  $("connectDriveBtn").addEventListener("click", connectDriveFile);
  $("csvBtn").addEventListener("click", exportCSV);
  $("pdfBtn").addEventListener("click", exportPDF);

  $("backupFileInput").addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) importBackupFile(file);
  });

  $("clearExamplesBtn").addEventListener("click", () => {
    const exampleCount = projects.filter((project) => project.isExample).length;

    if (!exampleCount) {
      alert("Não há projetos de exemplo para remover.");
      return;
    }

    const confirmed = confirm(
      `Remover ${exampleCount} projeto(s) de exemplo?`
    );

    if (confirmed) {
      projects = projects.filter((project) => !project.isExample);
      saveData();
      render();
    }
  });

  document.querySelectorAll(".close-modal").forEach((button) => {
    button.addEventListener("click", closeAllModals);
  });

  document.querySelectorAll(".overlay").forEach((overlay) => {
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeAllModals();
    });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAllModals();
  });

  loadData();
  render();
  restoreDriveFile();
})();