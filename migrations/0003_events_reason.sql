-- Why a step was left undone (checkout cancelled, tool run stopped, a door note
-- abandoned): its own column, so the funnel reads as one query and every event
-- keeps the fixed word beside it. The same word also stays in props.reason.
ALTER TABLE shipsite_events ADD COLUMN reason TEXT;
