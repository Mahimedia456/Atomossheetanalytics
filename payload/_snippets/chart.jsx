      {modules.satisfactionAgentPerformance !== false ? (
        <section data-pdf-section="true" data-pdf-keep-together="true" className="min-w-0">
          <ChartCard
            title="Agent Satisfaction Performance"
            subtitle="Assigned agents: Good vs Bad satisfaction responses in the current report filters"
            data={agentPerformanceData}
            height={Math.max(370, agentPerformanceData.length * 58 + 100)}
            showLimit={false}
            contentOverflow="auto"
            pieSeriesAsSlices
          >
            {agentPerformanceData.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={agentPerformanceData} layout="vertical" margin={{ top: 12, right: 45, left: 5, bottom: 20 }}>
                  <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} stroke="#a1a1aa" />
                  <YAxis dataKey="name" type="category" interval={0} width={125} stroke="#d4d4d8" tick={{ fontSize: 11 }} />
                  <Tooltip content={<DarkTooltip />} />
                  <Legend />
                  <Bar dataKey="good" name="Good" fill="#22c55e" radius={[0, 5, 5, 0]} isAnimationActive={false} />
                  <Bar dataKey="bad" name="Bad" fill="#ef4444" radius={[0, 5, 5, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : <div className="flex h-full items-center justify-center text-center text-sm font-semibold text-zinc-400">No assigned Good or Bad Satisfaction agents under the current filters.</div>}
          </ChartCard>
        </section>
      ) : null}

