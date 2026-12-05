-- 0033 schema hygiene
--
-- 1. Repairs universal character profiles backfilled by 0013 from v0.2 saves.
--    That backfill built `skills` and `statuses` from a scalar subquery, which
--    drops SQLite's JSON subtype, so they were stored as the JSON *string*
--    "[...]" instead of an array and the profile no longer matched its contract.
--    The repair re-parses those strings; profiles that are already arrays are
--    untouched. Revision advances by one, as every profile update must.
--
-- 2. Indexes every foreign key whose child columns were not the leading columns
--    of an existing index. With foreign keys enforced, deleting or re-keying a
--    parent row scans each unindexed child table once per row, and deleting a
--    save cascades through these tables. The indexes also serve the
--    per-campaign and per-scene lookups that filter on the same columns.
--    `foreign_key_indexes.test.mjs` keeps this property for future migrations.

UPDATE universal_character_profiles
SET
  profile_json = json_set(
    profile_json,
    '$.revision', revision + 1,
    '$.skills', json(json_extract(profile_json, '$.skills')),
    '$.statuses', json(json_extract(profile_json, '$.statuses'))
  ),
  revision = revision + 1
WHERE (
    json_type(profile_json, '$.skills') = 'text'
    OR json_type(profile_json, '$.statuses') = 'text'
  )
  AND json_valid(json_extract(profile_json, '$.skills'))
  AND json_valid(json_extract(profile_json, '$.statuses'));

CREATE INDEX idx_active_factions_generation_record_id_fk
  ON active_factions (generation_record_id);

CREATE INDEX idx_actor_knowledge_claim_id_fk
  ON actor_knowledge (claim_id);

CREATE INDEX idx_actor_knowledge_truth_id_fk
  ON actor_knowledge (truth_id);

CREATE INDEX idx_ai_candidates_superseded_by_candidate_id_fk
  ON ai_candidates (superseded_by_candidate_id);

CREATE INDEX idx_ai_candidates_supersedes_candidate_id_fk
  ON ai_candidates (supersedes_candidate_id);

CREATE INDEX idx_campaign_location_states_current_location_id_campaign_id_fk
  ON campaign_location_states (current_location_id, campaign_id);

CREATE INDEX idx_campaigns_fallback_model_profile_id_fk
  ON campaigns (fallback_model_profile_id);

CREATE INDEX idx_campaigns_default_model_profile_id_fk
  ON campaigns (default_model_profile_id);

CREATE INDEX idx_director_budget_cooldowns_source_run_id_source_ordinal_fk
  ON director_budget_cooldowns (source_run_id, source_ordinal);

CREATE INDEX idx_director_budget_decisions_proposal_run_id_proposal_ordinal_fk
  ON director_budget_decisions (proposal_run_id, proposal_ordinal);

CREATE INDEX idx_director_budget_decisions_evaluation_run_id_campaign_id_fk
  ON director_budget_decisions (evaluation_run_id, campaign_id);

CREATE INDEX idx_dynamic_locations_parent_location_id_campaign_id_fk
  ON dynamic_locations (parent_location_id, campaign_id);

CREATE INDEX idx_dynamic_locations_generation_record_id_fk
  ON dynamic_locations (generation_record_id);

CREATE INDEX idx_dynamic_quest_sources_actor_npc_id_fk
  ON dynamic_quest_sources (actor_npc_id);

CREATE INDEX idx_faction_action_events_faction_id_campaign_id_fk
  ON faction_action_events (faction_id, campaign_id);

CREATE INDEX idx_faction_action_events_world_fact_id_fk
  ON faction_action_events (world_fact_id);

CREATE INDEX idx_faction_action_events_quest_id_fk
  ON faction_action_events (quest_id);

CREATE INDEX idx_generation_records_model_profile_id_fk
  ON generation_records (model_profile_id);

CREATE INDEX idx_historical_summaries_generation_record_id_fk
  ON historical_summaries (generation_record_id);

CREATE INDEX idx_items_owner_character_id_fk
  ON items (owner_character_id);

CREATE INDEX idx_knowledge_claims_source_truth_id_fk
  ON knowledge_claims (source_truth_id);

CREATE INDEX idx_lazy_world_generation_plans_depends_on_intent_key_fk
  ON lazy_world_generation_plans (depends_on_intent_key);

CREATE INDEX idx_lazy_world_generation_transitions_intent_key_campaign_id_fk
  ON lazy_world_generation_transitions (intent_key, campaign_id);

CREATE INDEX idx_location_connections_second_location_id_campaign_id_fk
  ON location_connections (second_location_id, campaign_id);

CREATE INDEX idx_location_connections_first_location_id_campaign_id_fk
  ON location_connections (first_location_id, campaign_id);

CREATE INDEX idx_location_connections_generation_record_id_fk
  ON location_connections (generation_record_id);

CREATE INDEX idx_location_travel_events_to_location_id_campaign_id_fk
  ON location_travel_events (to_location_id, campaign_id);

CREATE INDEX idx_location_travel_events_from_location_id_campaign_id_fk
  ON location_travel_events (from_location_id, campaign_id);

CREATE INDEX idx_messages_generation_record_id_fk
  ON messages (generation_record_id);

CREATE INDEX idx_messages_speaker_npc_id_fk
  ON messages (speaker_npc_id);

CREATE INDEX idx_npc_lod_profiles_generation_record_id_fk
  ON npc_lod_profiles (generation_record_id);

CREATE INDEX idx_npc_lod_transitions_npc_id_fk
  ON npc_lod_transitions (npc_id);

CREATE INDEX idx_pending_ai_requests_model_profile_id_fk
  ON pending_ai_requests (model_profile_id);

CREATE INDEX idx_pending_ai_requests_turn_id_fk
  ON pending_ai_requests (turn_id);

CREATE INDEX idx_prefetch_candidates_lazy_intent_key_campaign_id_fk
  ON prefetch_candidates (lazy_intent_key, campaign_id);

CREATE INDEX idx_prefetch_events_candidate_id_campaign_id_fk
  ON prefetch_events (candidate_id, campaign_id);

CREATE INDEX idx_quest_graph_edges_target_quest_id_fk
  ON quest_graph_edges (target_quest_id);

CREATE INDEX idx_quest_pool_creation_intents_campaign_id_fk
  ON quest_pool_creation_intents (campaign_id);

CREATE INDEX idx_quest_pool_transitions_quest_id_campaign_id_fk
  ON quest_pool_transitions (quest_id, campaign_id);

CREATE INDEX idx_tavern_population_cycles_tavern_id_campaign_id_fk
  ON tavern_population_cycles (tavern_id, campaign_id);

CREATE INDEX idx_tavern_population_focus_events_tavern_id_npc_id_fk
  ON tavern_population_focus_events (tavern_id, npc_id);

CREATE INDEX idx_tavern_population_focus_events_tavern_id_campaign_id_fk
  ON tavern_population_focus_events (tavern_id, campaign_id);

CREATE INDEX idx_tavern_population_focus_events_npc_id_fk
  ON tavern_population_focus_events (npc_id);

CREATE INDEX idx_tavern_population_members_npc_id_fk
  ON tavern_population_members (npc_id);

CREATE INDEX idx_tavern_population_states_campaign_id_fk
  ON tavern_population_states (campaign_id);

CREATE INDEX idx_tavern_scene_actor_proposals_generation_record_id_fk
  ON tavern_scene_actor_proposals (generation_record_id);

CREATE INDEX idx_tavern_scene_actor_proposals_actor_npc_id_fk
  ON tavern_scene_actor_proposals (actor_npc_id);

CREATE INDEX idx_tavern_scene_actor_proposals_campaign_id_fk
  ON tavern_scene_actor_proposals (campaign_id);

CREATE INDEX idx_tavern_scene_actor_proposals_scene_id_fk
  ON tavern_scene_actor_proposals (scene_id);

CREATE INDEX idx_tavern_scene_participants_npc_id_fk
  ON tavern_scene_participants (npc_id);

CREATE INDEX idx_tavern_scene_participants_campaign_id_fk
  ON tavern_scene_participants (campaign_id);

CREATE INDEX idx_tavern_scene_turns_campaign_id_fk
  ON tavern_scene_turns (campaign_id);

CREATE INDEX idx_world_lore_entries_generation_record_id_fk
  ON world_lore_entries (generation_record_id);
