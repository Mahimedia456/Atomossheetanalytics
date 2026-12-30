import { useTableSort, SortHeader } from "../../../components/TableTools";
function formatPercentage(value) {
  return `${Number(value || 0).toFixed(1)}%`;
}

function formatMinutes(value) {
  return `${Number(value || 0).toFixed(1)} min`;
}

function formatHours(value) {
  return `${Number(value || 0).toFixed(1)} hr`;
}

export default function AgentReportTable({
  rows = [],
}) {
  const sorting = useTableSort(rows, {});

  return (
    <section className="dashboard-card overflow-hidden">
      <div className="border-b border-zinc-800 p-5">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#00dcc5]">
          Agent Report
        </p>

        <h2 className="mt-2 text-2xl font-black text-white">
          Agent Performance Summary
        </h2>

        <p className="mt-2 text-sm text-zinc-500">
          Showing {rows.length} agents.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="soft-table min-w-[1550px]">
          <thead>
            <tr>
              <SortHeader field="name" sorting={sorting}>Agent</SortHeader>
              <SortHeader field="assignedTickets" sorting={sorting}>Assigned</SortHeader>
              <SortHeader field="solvedTickets" sorting={sorting}>Solved</SortHeader>
              <SortHeader field="resolutionRate" sorting={sorting}>Resolution Rate</SortHeader>
              <SortHeader field="openTickets" sorting={sorting}>Open</SortHeader>
              <SortHeader field="pendingTickets" sorting={sorting}>Pending</SortHeader>
              <SortHeader field="goodSatisfaction" sorting={sorting}>Good</SortHeader>
              <SortHeader field="badSatisfaction" sorting={sorting}>Bad</SortHeader>
              <SortHeader field="satisfactionScore" sorting={sorting}>Satisfaction</SortHeader>
              <SortHeader field="averageFirstReplyMinutes" sorting={sorting}>First Reply</SortHeader>
              <SortHeader field="averageResolutionHours" sorting={sorting}>Resolution</SortHeader>
              <SortHeader field="averageTurnaroundHours" sorting={sorting}>Turnaround</SortHeader>
              <SortHeader field="slaCompliance" sorting={sorting}>SLA Met</SortHeader>
              <SortHeader field="slaBreached" sorting={sorting}>SLA Breached</SortHeader>
              <SortHeader field="performanceStatus" sorting={sorting}>Performance</SortHeader>
            </tr>
          </thead>

          <tbody>
            {!rows.length ? (
              <tr>
                <td
                  colSpan={15}
                  className="py-12 text-center"
                >
                  No agent records found.
                </td>
              </tr>
            ) : null}

            {sorting.sortedRows.map((row) => (
              <tr key={row.name}>
                <td className="font-black text-white">
                  {row.name}
                </td>
                <td>{row.assignedTickets}</td>
                <td>{row.solvedTickets}</td>
                <td>
                  {formatPercentage(
                    row.resolutionRate
                  )}
                </td>
                <td>{row.openTickets}</td>
                <td>{row.pendingTickets}</td>
                <td>{row.goodSatisfaction}</td>
                <td>{row.badSatisfaction}</td>
                <td>
                  {formatPercentage(
                    row.satisfactionScore
                  )}
                </td>
                <td>
                  {formatMinutes(
                    row.averageFirstReplyMinutes
                  )}
                </td>
                <td>
                  {formatHours(
                    row.averageResolutionHours
                  )}
                </td>
                <td>
                  {formatHours(
                    row.averageTurnaroundHours
                  )}
                </td>
                <td>
                  {formatPercentage(
                    row.slaCompliance
                  )}
                </td>
                <td>
                  {formatPercentage(
                    row.slaBreached
                  )}
                </td>
                <td>{row.performanceStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
