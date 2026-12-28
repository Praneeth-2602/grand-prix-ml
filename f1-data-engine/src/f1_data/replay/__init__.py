"""replay — producer, sinks, fault injection.

Reads gold tables for a session and emits events in event-time order:
lap.completed, position.update, weather.update, race_control, pit.
Deterministic with a seed; sinks are Kafka, JSONL file and stdout.
"""
