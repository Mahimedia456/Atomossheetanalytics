  function displayedAgent(row) {
    const key = `${row.sheetRowNumber}:${getTicketId(row)}`;
    return Object.prototype.hasOwnProperty.call(savedAgents, key)
      ? savedAgents[key]
      : String(row.agent ?? "");
  }

  function onAgentSaved(value) {
    if (!agentRow) return;
    const key = `${agentRow.sheetRowNumber}:${getTicketId(agentRow)}`;
    setSavedAgents(prev => ({ ...prev, [key]: String(value ?? "") }));
    setNoteFeedback(`Agent updated in Google Sheet for ticket ${getTicketId(agentRow)}.`);
    setAgentRow(null);
  }

