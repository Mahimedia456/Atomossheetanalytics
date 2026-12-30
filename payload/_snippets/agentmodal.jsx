      {agentRow ? (
        <SatisfactionAgentEditor
          key={`${agentRow.sheetRowNumber}-${getTicketId(agentRow)}`}
          row={agentRow}
          currentAgent={displayedAgent(agentRow)}
          availableAgents={agentOptions}
          onSave={onSaveAgent}
          onSaved={onAgentSaved}
          onClose={() => setAgentRow(null)}
        />
      ) : null}
