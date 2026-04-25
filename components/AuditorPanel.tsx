import { useSignal } from '@preact/signals';
import {
	auditorOpen,
	conversationId,
	costInputPerM,
	costOutputPerM,
	metrics,
	orgId,
	sessionTokenTally,
} from '../lib/state';
import { persistCosts, persistSessionTally } from '../lib/storage-settings';

function estimateCost(turnUserTokens: number, turnAssistantTokens: number): string {
	const inRate = costInputPerM.value;
	const outRate = costOutputPerM.value;
	if (!inRate && !outRate) return '—';
	const usd = (turnUserTokens / 1e6) * inRate + (turnAssistantTokens / 1e6) * outRate;
	return usd < 0.0001 ? '<$0.0001' : `$${usd.toFixed(4)}`;
}

async function copyToClipboard(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		return false;
	}
}

function shortId(id: string | null, max = 10): string {
	if (!id) return '';
	return id.length <= max ? id : `${id.slice(0, max)}…`;
}

export function AuditorPanel() {
	const plannerTarget = useSignal(200000);
	const showAdvanced = useSignal(false);
	const showTurnsTable = useSignal(true);
	const copyStatus = useSignal<string | null>(null);

	const open = auditorOpen.value;
	const m = metrics.value;
	const conv = conversationId.value;
	const oid = orgId.value;

	const flash = (msg: string) => {
		copyStatus.value = msg;
		window.setTimeout(() => {
			copyStatus.value = null;
		}, 2200);
	};

	const exportJson = async () => {
		const snapshot = {
			exportedAt: new Date().toISOString(),
			conversationId: conv,
			orgId: oid,
			totalTokens: m?.totalTokens,
			trunkMessageCount: m?.trunkMessageCount,
			turns: m?.turns,
			messages: m?.messages,
			sessionTokenTally: sessionTokenTally.value,
			disclaimer: 'Approximate o200k tokenizer counts — not billing.',
		};
		const ok = await copyToClipboard(JSON.stringify(snapshot, null, 2));
		flash(ok ? 'Audit JSON copied to clipboard.' : 'Could not copy — check clipboard permission.');
	};

	const exportCsv = async () => {
		const rows = (m?.turns ?? []).map((t) =>
			[
				t.turnIndex,
				t.userTokens,
				t.assistantTokens,
				t.combinedTokens,
				`"${t.userPreview.replaceAll('"', '""')}"`,
				`"${t.assistantPreview.replaceAll('"', '""')}"`,
			].join(',')
		);
		const header = 'turn,prompt_tokens,reply_tokens,turn_tokens,prompt_preview,reply_preview';
		const ok = await copyToClipboard([header, ...rows].join('\n'));
		flash(ok ? 'Turns CSV copied to clipboard.' : 'Could not copy — check clipboard permission.');
	};

	const copySummary = async () => {
		const turns = m?.turns ?? [];
		const total = m?.totalTokens ?? 0;
		const avg = turns.length ? Math.round(turns.reduce((s, t) => s + t.combinedTokens, 0) / turns.length) : 0;
		const maxTurn = turns.length ? Math.max(...turns.map((t) => t.combinedTokens)) : 0;
		const summary = [
			`Conversation summary (${new Date().toLocaleString()})`,
			`- Conversation ID: ${conv ?? 'n/a'}`,
			`- Approx tokens (active branch): ${total.toLocaleString()}`,
			`- Turns counted: ${turns.length}`,
			`- Average tokens/turn: ${avg.toLocaleString()}`,
			`- Largest turn: ${maxTurn.toLocaleString()} tokens`,
			`- Session tally: ${sessionTokenTally.value.toLocaleString()}`,
			`- Note: counts are approximate (o200k tokenizer), not billing numbers.`,
		].join('\n');
		const ok = await copyToClipboard(summary);
		flash(ok ? 'Summary copied to clipboard.' : 'Could not copy — check clipboard permission.');
	};

	const resetTally = async () => {
		sessionTokenTally.value = 0;
		await persistSessionTally(0);
		flash('Session tally reset.');
	};

	const saveCosts = async () => {
		await persistCosts(costInputPerM.value, costOutputPerM.value);
		flash('Rates saved.');
	};

	if (!open) {
		return (
			<button
				type="button"
				class="auditor__fab"
				title="Open Token Auditor (Alt+Shift+A)"
				aria-label="Open Token Auditor"
				onClick={() => {
					auditorOpen.value = true;
				}}
			>
				AT
			</button>
		);
	}

	const turns = m?.turns ?? [];
	const avgTurnTokens = turns.length
		? Math.round(turns.reduce((sum, t) => sum + t.combinedTokens, 0) / turns.length)
		: 0;
	const contextPercent = m ? (m.totalTokens / 200000) * 100 : 0;
	const highContext = contextPercent >= 75;
	const maxTurnTokens = turns.length ? Math.max(...turns.map((t) => t.combinedTokens)) : 0;
	const inputTokens = turns.reduce((sum, t) => sum + t.userTokens, 0);
	const outputTokens = turns.reduce((sum, t) => sum + t.assistantTokens, 0);
	const totalTurnTokens = inputTokens + outputTokens;
	const inputShare = totalTurnTokens ? Math.round((inputTokens / totalTurnTokens) * 100) : 0;
	const outputShare = totalTurnTokens ? 100 - inputShare : 0;
	const remainingToTarget = Math.max(0, plannerTarget.value - (m?.totalTokens ?? 0));
	const estimatedTurnsLeft = avgTurnTokens > 0 ? Math.floor(remainingToTarget / avgTurnTokens) : 0;

	return (
		<div class="auditor" role="dialog" aria-label="Token auditor">
			<div class="auditor__header">
				<div class="auditor__headerText">
					<div class="auditor__title">Token auditor</div>
					<div class="auditor__subtitle">
						Local estimate · not affiliated with Anthropic
						{conv ? (
							<span class="auditor__idPill" title={conv}>
								Chat {shortId(conv, 12)}
							</span>
						) : null}
					</div>
				</div>
				<div class="auditor__headerRight">
					<span class="auditor__badge">Audit</span>
					<button
						type="button"
						class="auditor__iconBtn"
						title="Close panel"
						aria-label="Close panel"
						onClick={(e) => {
							e.stopPropagation();
							auditorOpen.value = false;
						}}
					>
						×
					</button>
				</div>
			</div>

			{copyStatus.value ? (
				<div class="auditor__toast" role="status" aria-live="polite">
					{copyStatus.value}
				</div>
			) : null}

			<div class="auditor__actions">
				<button type="button" class="auditor__btn auditor__btn--primary" onClick={() => void exportJson()}>
					Copy audit JSON
				</button>
				<button type="button" class="auditor__btn" onClick={() => void exportCsv()}>
					Copy turns CSV
				</button>
				<button type="button" class="auditor__btn" onClick={() => void copySummary()}>
					Copy summary
				</button>
				<button
					type="button"
					class="auditor__btn auditor__btn--ghost"
					onClick={() => {
						showAdvanced.value = !showAdvanced.value;
					}}
				>
					{showAdvanced.value ? 'Hide advanced' : 'Advanced'}
				</button>
				<button
					type="button"
					class="auditor__btn auditor__btn--ghost"
					onClick={() => {
						showTurnsTable.value = !showTurnsTable.value;
					}}
				>
					{showTurnsTable.value ? 'Hide turns' : 'Show turns'}
				</button>
			</div>

			<div
				class="auditor__body"
				onWheel={(e) => e.stopPropagation()}
				onTouchMove={(e) => e.stopPropagation()}
			>
				{highContext ? (
					<div class="auditor__alert">
						<div class="auditor__alertTitle">High context</div>
						<p class="auditor__alertBody">
							About <strong>{Math.round(contextPercent)}%</strong> of a 200k reference window is in use on this
							branch.
						</p>
					</div>
				) : null}

				<section class="auditor__section" aria-labelledby="auditor-metrics-heading">
					<h2 id="auditor-metrics-heading" class="auditor__sectionTitle">
						Overview
					</h2>
					<div class="auditor__grid">
						<div class="auditor__stat">
							<span class="auditor__statLabel">This chat (~tokens)</span>
							<strong class="auditor__statValue">{m ? m.totalTokens.toLocaleString() : '—'}</strong>
							<span class="auditor__statHint">Active branch total</span>
						</div>
						<div class="auditor__stat">
							<span class="auditor__statLabel">Session tally</span>
							<strong class="auditor__statValue">{sessionTokenTally.value.toLocaleString()}</strong>
							<span class="auditor__statHint">This browser profile</span>
						</div>
						<div class="auditor__stat">
							<span class="auditor__statLabel">Avg turn</span>
							<strong class="auditor__statValue">{avgTurnTokens.toLocaleString()}</strong>
							<span class="auditor__statHint">Mean of counted turns</span>
						</div>
						<div class="auditor__stat">
							<span class="auditor__statLabel">Largest turn</span>
							<strong class="auditor__statValue">{maxTurnTokens.toLocaleString()}</strong>
							<span class="auditor__statHint">Single turn max</span>
						</div>
					</div>
				</section>

				<section class="auditor__section" aria-labelledby="auditor-context-heading">
					<h2 id="auditor-context-heading" class="auditor__sectionTitle">
						Context vs 200k reference
					</h2>
					<div class="auditor__meter" role="img" aria-label={`About ${Math.round(contextPercent)} percent of reference context`}>
						<div class="auditor__meterBar" style={{ width: `${Math.min(100, contextPercent)}%` }} />
					</div>
					<p class="auditor__sectionFoot">
						{m ? `${m.totalTokens.toLocaleString()} tokens` : '—'} · {turns.length} turn{turns.length === 1 ? '' : 's'}{' '}
						counted
					</p>
				</section>

				<section class="auditor__section" aria-labelledby="auditor-mix-heading">
					<h2 id="auditor-mix-heading" class="auditor__sectionTitle">
						Input vs output (turn sums)
					</h2>
					<div class="auditor__mix" role="img" aria-label={`${inputShare} percent input, ${outputShare} percent output`}>
						<div class="auditor__mixIn" style={{ width: `${inputShare}%` }} />
						<div class="auditor__mixOut" style={{ width: `${outputShare}%` }} />
					</div>
					<div class="auditor__mixLegend">
						<span>
							<span class="auditor__dot auditor__dot--in" /> Prompt ~{inputTokens.toLocaleString()} tok ({inputShare}%)
						</span>
						<span>
							<span class="auditor__dot auditor__dot--out" /> Reply ~{outputTokens.toLocaleString()} tok ({outputShare}%)
						</span>
					</div>
				</section>

				<section class="auditor__section" aria-labelledby="auditor-planner-heading">
					<h2 id="auditor-planner-heading" class="auditor__sectionTitle">
						Planner
					</h2>
					<div class="auditor__plannerRow">
						<label class="auditor__fieldLabel" for="auditor-planner-target">
							Target context (tokens)
						</label>
						<input
							id="auditor-planner-target"
							class="auditor__input"
							type="number"
							min="1000"
							step="1000"
							value={plannerTarget.value}
							onInput={(e) => {
								plannerTarget.value = Math.max(1000, Number((e.target as HTMLInputElement).value) || 200000);
							}}
						/>
					</div>
					<p class="auditor__plannerHint">
						~{remainingToTarget.toLocaleString()} tokens headroom · ~{estimatedTurnsLeft.toLocaleString()} turns at
						current average
					</p>
				</section>

				{showAdvanced.value ? (
					<section class="auditor__section" aria-labelledby="auditor-advanced-heading">
						<h2 id="auditor-advanced-heading" class="auditor__sectionTitle">
							Advanced
						</h2>
						<div class="auditor__advancedActions">
							<button type="button" class="auditor__btn" onClick={() => void resetTally()}>
								Reset session tally
							</button>
						</div>
						<div class="auditor__costGrid">
							<span class="auditor__fieldLabel">Indicative $/1M (input)</span>
							<input
								class="auditor__input"
								type="number"
								step="0.01"
								min="0"
								placeholder="0"
								aria-label="Dollars per million input tokens"
								value={costInputPerM.value || ''}
								onInput={(e) => {
									costInputPerM.value = Number((e.target as HTMLInputElement).value) || 0;
								}}
							/>
							<span class="auditor__fieldLabel">Indicative $/1M (output)</span>
							<input
								class="auditor__input"
								type="number"
								step="0.01"
								min="0"
								placeholder="0"
								aria-label="Dollars per million output tokens"
								value={costOutputPerM.value || ''}
								onInput={(e) => {
									costOutputPerM.value = Number((e.target as HTMLInputElement).value) || 0;
								}}
							/>
						</div>
						<button type="button" class="auditor__btn auditor__btn--primary" onClick={() => void saveCosts()}>
							Save rates
						</button>
						<p class="auditor__hint">
							Cost column uses your rates only; leave both at 0 to hide ~$ in the turn list.
						</p>
					</section>
				) : null}

				{showTurnsTable.value ? (
					<section class="auditor__section auditor__section--turns" aria-labelledby="auditor-turns-heading">
						<h2 id="auditor-turns-heading" class="auditor__sectionTitle">
							Turns
						</h2>
						{turns.length === 0 ? (
							<p class="auditor__empty">Open a conversation with messages on the active branch to see per-turn counts.</p>
						) : (
							<ul class="auditor__turnList">
								{turns.map((t) => (
									<li key={`${t.turnIndex}-${t.userUuid}-${t.assistantUuid}`} class="auditor__turn">
										<div class="auditor__turnTop">
											<span class="auditor__turnNum">Turn {t.turnIndex}</span>
											<div class="auditor__chips" aria-label="Token counts for this turn">
												<span class="auditor__chip" title="Prompt tokens">
													In <strong>{t.userTokens.toLocaleString()}</strong>
												</span>
												<span class="auditor__chip" title="Reply tokens">
													Out <strong>{t.assistantTokens.toLocaleString()}</strong>
												</span>
												<span class="auditor__chip auditor__chip--accent" title="Combined turn tokens">
													Σ <strong>{t.combinedTokens.toLocaleString()}</strong>
												</span>
												<span class="auditor__chip" title="Indicative cost">
													~$ {estimateCost(t.userTokens, t.assistantTokens)}
												</span>
											</div>
										</div>
										<div class="auditor__previewGrid">
											<div class="auditor__previewCol">
												<div class="auditor__previewLabel">Prompt</div>
												<div class="auditor__previewText" title={t.userPreview}>
													{t.userPreview || '—'}
												</div>
											</div>
											<div class="auditor__previewCol">
												<div class="auditor__previewLabel">Reply</div>
												<div class="auditor__previewText" title={t.assistantPreview}>
													{t.assistantPreview || '—'}
												</div>
											</div>
										</div>
									</li>
								))}
							</ul>
						)}
					</section>
				) : null}
			</div>
		</div>
	);
}
