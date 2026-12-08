
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "admin_profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"admin_roles": {
                  Row: {
                    "created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "admin_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"answer_characteristic_scores": {
                  Row: {
                    "answer_id": string,"challenge_version_id": string,"characteristic_id": string,"score": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_id": string,"challenge_version_id": string,"characteristic_id": string,"score": number
                  }
                  Update: {
                    "answer_id"?: string,"challenge_version_id"?: string,"characteristic_id"?: string,"score"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "answer_characteristic_scores_answer_id_fkey"
      columns: ["answer_id"]
isOneToOne: false
      referencedRelation: "challenge_answers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "answer_characteristic_scores_challenge_version_id_answer_i_fkey"
      columns: ["challenge_version_id","answer_id"]
isOneToOne: false
      referencedRelation: "challenge_answers"
      referencedColumns: ["challenge_version_id","id"]
    },{
      foreignKeyName: "answer_characteristic_scores_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "answer_scores_characteristic_enabled_fk"
      columns: ["challenge_version_id","characteristic_id"]
isOneToOne: false
      referencedRelation: "challenge_version_characteristics"
      referencedColumns: ["challenge_version_id","characteristic_id"]
    }
                  ]
                },"answer_characteristic_session_scores": {
                  Row: {
                    "characteristic_id": string,"max_possible_score": number,"response_id": string,"score": number,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "characteristic_id": string,"max_possible_score": number,"response_id": string,"score": number,"session_id": string
                  }
                  Update: {
                    "characteristic_id"?: string,"max_possible_score"?: number,"response_id"?: string,"score"?: number,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "answer_characteristic_session_score_response_id_session_id_fkey"
      columns: ["response_id","session_id"]
isOneToOne: false
      referencedRelation: "challenge_responses"
      referencedColumns: ["id","session_id"]
    },{
      foreignKeyName: "answer_characteristic_session_scores_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    }
                  ]
                },"answer_translations": {
                  Row: {
                    "answer_id": string,"challenge_version_id": string,"feedback": string,"label": string,"language_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_id": string,"challenge_version_id": string,"feedback"?: string,"label": string,"language_code": string
                  }
                  Update: {
                    "answer_id"?: string,"challenge_version_id"?: string,"feedback"?: string,"label"?: string,"language_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "answer_translations_answer_id_fkey"
      columns: ["answer_id"]
isOneToOne: false
      referencedRelation: "challenge_answers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "answer_translations_challenge_version_id_answer_id_fkey"
      columns: ["challenge_version_id","answer_id"]
isOneToOne: false
      referencedRelation: "challenge_answers"
      referencedColumns: ["challenge_version_id","id"]
    }
                  ]
                },"badge_condition_groups": {
                  Row: {
                    "display_order": number,"id": string,"match_mode": string,"quest_version_badge_id": string,"quest_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_order"?: number,"id"?: string,"match_mode"?: string,"quest_version_badge_id": string,"quest_version_id": string
                  }
                  Update: {
                    "display_order"?: number,"id"?: string,"match_mode"?: string,"quest_version_badge_id"?: string,"quest_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "badge_condition_groups_quest_version_id_quest_version_badg_fkey"
      columns: ["quest_version_id","quest_version_badge_id"]
isOneToOne: false
      referencedRelation: "quest_version_badges"
      referencedColumns: ["quest_version_id","id"]
    }
                  ]
                },"badge_conditions": {
                  Row: {
                    "characteristic_id": string | null,"condition_group_id": string,"condition_type": Database["public"]['Enums']["badge_condition_type"],"id": string,"minimum_score": number | null,"quest_version_challenge_id": string | null,"quest_version_id": string,"quest_version_location_id": string | null,"target_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "characteristic_id"?: string | null,"condition_group_id": string,"condition_type": Database["public"]['Enums']["badge_condition_type"],"id"?: string,"minimum_score"?: number | null,"quest_version_challenge_id"?: string | null,"quest_version_id": string,"quest_version_location_id"?: string | null,"target_count"?: number | null
                  }
                  Update: {
                    "characteristic_id"?: string | null,"condition_group_id"?: string,"condition_type"?: Database["public"]['Enums']["badge_condition_type"],"id"?: string,"minimum_score"?: number | null,"quest_version_challenge_id"?: string | null,"quest_version_id"?: string,"quest_version_location_id"?: string | null,"target_count"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "badge_conditions_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "badge_conditions_quest_version_id_condition_group_id_fkey"
      columns: ["quest_version_id","condition_group_id"]
isOneToOne: false
      referencedRelation: "badge_condition_groups"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "badge_conditions_quest_version_id_quest_version_challenge__fkey"
      columns: ["quest_version_id","quest_version_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "badge_conditions_quest_version_id_quest_version_location_i_fkey"
      columns: ["quest_version_id","quest_version_location_id"]
isOneToOne: false
      referencedRelation: "quest_version_locations"
      referencedColumns: ["quest_version_id","id"]
    }
                  ]
                },"badge_translations": {
                  Row: {
                    "badge_version_id": string,"description": string,"language_code": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_version_id": string,"description"?: string,"language_code": string,"name": string
                  }
                  Update: {
                    "badge_version_id"?: string,"description"?: string,"language_code"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "badge_translations_badge_version_id_fkey"
      columns: ["badge_version_id"]
isOneToOne: false
      referencedRelation: "badge_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"badge_versions": {
                  Row: {
                    "badge_id": string,"created_at": string,"created_by": string | null,"id": string,"image_media_id": string | null,"published_at": string | null,"status": string,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_media_id"?: string | null,"published_at"?: string | null,"status"?: string,"version_number": number
                  }
                  Update: {
                    "badge_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"image_media_id"?: string | null,"published_at"?: string | null,"status"?: string,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "badge_versions_badge_id_fkey"
      columns: ["badge_id"]
isOneToOne: false
      referencedRelation: "badges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "badge_versions_image_media_id_fkey"
      columns: ["image_media_id"]
isOneToOne: false
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    }
                  ]
                },"badges": {
                  Row: {
                    "badge_key": string,"category": Database["public"]['Enums']["badge_category"],"created_at": string,"id": string,"is_active": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_key": string,"category": Database["public"]['Enums']["badge_category"],"created_at"?: string,"id"?: string,"is_active"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "badge_key"?: string,"category"?: Database["public"]['Enums']["badge_category"],"created_at"?: string,"id"?: string,"is_active"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"challenge_answers": {
                  Row: {
                    "answer_key": string,"challenge_version_id": string,"display_order": number,"id": string,"is_correct": boolean | null,"points": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_key": string,"challenge_version_id": string,"display_order"?: number,"id"?: string,"is_correct"?: boolean | null,"points"?: number
                  }
                  Update: {
                    "answer_key"?: string,"challenge_version_id"?: string,"display_order"?: number,"id"?: string,"is_correct"?: boolean | null,"points"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_answers_challenge_version_id_fkey"
      columns: ["challenge_version_id"]
isOneToOne: false
      referencedRelation: "challenge_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_prerequisites": {
                  Row: {
                    "prerequisite_challenge_id": string,"quest_version_challenge_id": string,"quest_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "prerequisite_challenge_id": string,"quest_version_challenge_id": string,"quest_version_id": string
                  }
                  Update: {
                    "prerequisite_challenge_id"?: string,"quest_version_challenge_id"?: string,"quest_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_prerequisites_quest_version_id_prerequisite_chal_fkey"
      columns: ["quest_version_id","prerequisite_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "challenge_prerequisites_quest_version_id_quest_version_cha_fkey"
      columns: ["quest_version_id","quest_version_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["quest_version_id","id"]
    }
                  ]
                },"challenge_responses": {
                  Row: {
                    "answer_id": string,"answered_at": string,"challenge_version_id": string,"id": string,"quest_version_challenge_id": string,"quest_version_id": string,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_id": string,"answered_at"?: string,"challenge_version_id": string,"id"?: string,"quest_version_challenge_id": string,"quest_version_id": string,"session_id": string
                  }
                  Update: {
                    "answer_id"?: string,"answered_at"?: string,"challenge_version_id"?: string,"id"?: string,"quest_version_challenge_id"?: string,"quest_version_id"?: string,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_responses_challenge_version_id_answer_id_fkey"
      columns: ["challenge_version_id","answer_id"]
isOneToOne: false
      referencedRelation: "challenge_answers"
      referencedColumns: ["challenge_version_id","id"]
    },{
      foreignKeyName: "challenge_responses_quest_version_challenge_id_challenge_v_fkey"
      columns: ["quest_version_challenge_id","challenge_version_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["id","challenge_version_id"]
    },{
      foreignKeyName: "challenge_responses_quest_version_id_quest_version_challen_fkey"
      columns: ["quest_version_id","quest_version_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "challenge_responses_session_id_quest_version_id_fkey"
      columns: ["session_id","quest_version_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id","quest_version_id"]
    }
                  ]
                },"challenge_translations": {
                  Row: {
                    "challenge_version_id": string,"historical_explanation": string,"introduction": string,"language_code": string,"question": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_version_id": string,"historical_explanation"?: string,"introduction"?: string,"language_code": string,"question": string
                  }
                  Update: {
                    "challenge_version_id"?: string,"historical_explanation"?: string,"introduction"?: string,"language_code"?: string,"question"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_translations_challenge_version_id_fkey"
      columns: ["challenge_version_id"]
isOneToOne: false
      referencedRelation: "challenge_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_version_characteristics": {
                  Row: {
                    "challenge_version_id": string,"characteristic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_version_id": string,"characteristic_id": string
                  }
                  Update: {
                    "challenge_version_id"?: string,"characteristic_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_version_characteristics_challenge_version_id_fkey"
      columns: ["challenge_version_id"]
isOneToOne: false
      referencedRelation: "challenge_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_version_characteristics_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_version_media": {
                  Row: {
                    "challenge_version_id": string,"display_order": number,"id": string,"media_asset_id": string,"media_role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_version_id": string,"display_order"?: number,"id"?: string,"media_asset_id": string,"media_role"?: string
                  }
                  Update: {
                    "challenge_version_id"?: string,"display_order"?: number,"id"?: string,"media_asset_id"?: string,"media_role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_version_media_challenge_version_id_fkey"
      columns: ["challenge_version_id"]
isOneToOne: false
      referencedRelation: "challenge_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_version_media_media_asset_id_fkey"
      columns: ["media_asset_id"]
isOneToOne: false
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    }
                  ]
                },"challenge_versions": {
                  Row: {
                    "challenge_id": string,"challenge_type": Database["public"]['Enums']["challenge_type"],"created_at": string,"created_by": string | null,"id": string,"published_at": string | null,"status": string,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"challenge_type": Database["public"]['Enums']["challenge_type"],"created_at"?: string,"created_by"?: string | null,"id"?: string,"published_at"?: string | null,"status"?: string,"version_number": number
                  }
                  Update: {
                    "challenge_id"?: string,"challenge_type"?: Database["public"]['Enums']["challenge_type"],"created_at"?: string,"created_by"?: string | null,"id"?: string,"published_at"?: string | null,"status"?: string,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_versions_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "challenge_key": string,"created_at": string,"created_by": string | null,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_key": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "challenge_key"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"characteristic_translations": {
                  Row: {
                    "characteristic_id": string,"description": string,"language_code": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "characteristic_id": string,"description"?: string,"language_code": string,"name": string
                  }
                  Update: {
                    "characteristic_id"?: string,"description"?: string,"language_code"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "characteristic_translations_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    }
                  ]
                },"characteristics": {
                  Row: {
                    "characteristic_key": string,"created_at": string,"display_order": number,"id": string,"illustration_media_id": string | null,"is_active": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "characteristic_key": string,"created_at"?: string,"display_order"?: number,"id"?: string,"illustration_media_id"?: string | null,"is_active"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "characteristic_key"?: string,"created_at"?: string,"display_order"?: number,"id"?: string,"illustration_media_id"?: string | null,"is_active"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "characteristics_illustration_media_id_fkey"
      columns: ["illustration_media_id"]
isOneToOne: false
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_answer_statistics": {
                  Row: {
                    "answer_id": string,"challenge_version_id": string,"quest_version_challenge_id": string,"quest_version_id": string,"response_count": number,"statistic_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_id": string,"challenge_version_id": string,"quest_version_challenge_id": string,"quest_version_id": string,"response_count"?: number,"statistic_date": string
                  }
                  Update: {
                    "answer_id"?: string,"challenge_version_id"?: string,"quest_version_challenge_id"?: string,"quest_version_id"?: string,"response_count"?: number,"statistic_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_answer_statistics_answer_id_fkey"
      columns: ["answer_id"]
isOneToOne: false
      referencedRelation: "challenge_answers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "daily_answer_statistics_challenge_version_id_answer_id_fkey"
      columns: ["challenge_version_id","answer_id"]
isOneToOne: false
      referencedRelation: "challenge_answers"
      referencedColumns: ["challenge_version_id","id"]
    },{
      foreignKeyName: "daily_answer_statistics_quest_version_challenge_id_challen_fkey"
      columns: ["quest_version_challenge_id","challenge_version_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["id","challenge_version_id"]
    },{
      foreignKeyName: "daily_answer_statistics_quest_version_id_quest_version_cha_fkey"
      columns: ["quest_version_id","quest_version_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["quest_version_id","id"]
    }
                  ]
                },"daily_badge_statistics": {
                  Row: {
                    "awards": number,"quest_version_badge_id": string,"statistic_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "awards"?: number,"quest_version_badge_id": string,"statistic_date": string
                  }
                  Update: {
                    "awards"?: number,"quest_version_badge_id"?: string,"statistic_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_badge_statistics_quest_version_badge_id_fkey"
      columns: ["quest_version_badge_id"]
isOneToOne: false
      referencedRelation: "quest_version_badges"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_challenge_statistics": {
                  Row: {
                    "quest_version_challenge_id": string,"responses": number,"statistic_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "quest_version_challenge_id": string,"responses"?: number,"statistic_date": string
                  }
                  Update: {
                    "quest_version_challenge_id"?: string,"responses"?: number,"statistic_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_challenge_statistics_quest_version_challenge_id_fkey"
      columns: ["quest_version_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["id"]
    }
                  ]
                },"daily_quest_statistics": {
                  Row: {
                    "completions": number,"quest_version_id": string,"starts": number,"statistic_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completions"?: number,"quest_version_id": string,"starts"?: number,"statistic_date": string
                  }
                  Update: {
                    "completions"?: number,"quest_version_id"?: string,"starts"?: number,"statistic_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "daily_quest_statistics_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"earned_badges": {
                  Row: {
                    "awarded_at": string,"id": string,"quest_version_badge_id": string,"quest_version_id": string,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "awarded_at"?: string,"id"?: string,"quest_version_badge_id": string,"quest_version_id": string,"session_id": string
                  }
                  Update: {
                    "awarded_at"?: string,"id"?: string,"quest_version_badge_id"?: string,"quest_version_id"?: string,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "earned_badges_quest_version_badge_id_fkey"
      columns: ["quest_version_badge_id"]
isOneToOne: false
      referencedRelation: "quest_version_badges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "earned_badges_quest_version_id_quest_version_badge_id_fkey"
      columns: ["quest_version_id","quest_version_badge_id"]
isOneToOne: false
      referencedRelation: "quest_version_badges"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "earned_badges_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "earned_badges_session_id_quest_version_id_fkey"
      columns: ["session_id","quest_version_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id","quest_version_id"]
    }
                  ]
                },"email_delivery_logs": {
                  Row: {
                    "attempted_at": string,"completed_at": string | null,"delivery_status": string,"error_category": string | null,"id": string,"provider_message_id": string | null,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempted_at"?: string,"completed_at"?: string | null,"delivery_status": string,"error_category"?: string | null,"id"?: string,"provider_message_id"?: string | null,"session_id": string
                  }
                  Update: {
                    "attempted_at"?: string,"completed_at"?: string | null,"delivery_status"?: string,"error_category"?: string | null,"id"?: string,"provider_message_id"?: string | null,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_delivery_logs_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"location_version_translations": {
                  Row: {
                    "description": string,"historical_background": string,"language_code": string,"location_version_id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string,"historical_background"?: string,"language_code": string,"location_version_id": string,"name": string
                  }
                  Update: {
                    "description"?: string,"historical_background"?: string,"language_code"?: string,"location_version_id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "location_version_translations_location_version_id_fkey"
      columns: ["location_version_id"]
isOneToOne: false
      referencedRelation: "location_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"location_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"image_media_id": string | null,"location_id": string,"published_at": string | null,"status": string,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"image_media_id"?: string | null,"location_id": string,"published_at"?: string | null,"status"?: string,"version_number": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"image_media_id"?: string | null,"location_id"?: string,"published_at"?: string | null,"status"?: string,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "location_versions_image_media_id_fkey"
      columns: ["image_media_id"]
isOneToOne: false
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "location_versions_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "museum_locations"
      referencedColumns: ["id"]
    }
                  ]
                },"media_assets": {
                  Row: {
                    "byte_size": number | null,"created_at": string,"created_by": string | null,"id": string,"media_type": string,"mime_type": string | null,"storage_bucket": string | null,"storage_path": string | null,"vimeo_privacy_hash": string | null,"vimeo_video_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "byte_size"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"media_type": string,"mime_type"?: string | null,"storage_bucket"?: string | null,"storage_path"?: string | null,"vimeo_privacy_hash"?: string | null,"vimeo_video_id"?: string | null
                  }
                  Update: {
                    "byte_size"?: number | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"media_type"?: string,"mime_type"?: string | null,"storage_bucket"?: string | null,"storage_path"?: string | null,"vimeo_privacy_hash"?: string | null,"vimeo_video_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"museum_locations": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"location_key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"location_key": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"location_key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profile_character_rules": {
                  Row: {
                    "characteristic_id": string,"minimum_normalized_score": number | null,"profile_character_version_id": string,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "characteristic_id": string,"minimum_normalized_score"?: number | null,"profile_character_version_id": string,"weight"?: number
                  }
                  Update: {
                    "characteristic_id"?: string,"minimum_normalized_score"?: number | null,"profile_character_version_id"?: string,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_character_rules_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_character_rules_profile_character_version_id_fkey"
      columns: ["profile_character_version_id"]
isOneToOne: false
      referencedRelation: "profile_character_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_character_translations": {
                  Row: {
                    "description": string,"language_code": string,"profile_character_version_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string,"language_code": string,"profile_character_version_id": string,"title": string
                  }
                  Update: {
                    "description"?: string,"language_code"?: string,"profile_character_version_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_character_translation_profile_character_version_id_fkey"
      columns: ["profile_character_version_id"]
isOneToOne: false
      referencedRelation: "profile_character_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_character_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"display_priority": number,"id": string,"illustration_media_id": string | null,"is_fallback": boolean,"profile_character_id": string,"published_at": string | null,"status": string,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"display_priority"?: number,"id"?: string,"illustration_media_id"?: string | null,"is_fallback"?: boolean,"profile_character_id": string,"published_at"?: string | null,"status"?: string,"version_number": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"display_priority"?: number,"id"?: string,"illustration_media_id"?: string | null,"is_fallback"?: boolean,"profile_character_id"?: string,"published_at"?: string | null,"status"?: string,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_character_versions_illustration_media_id_fkey"
      columns: ["illustration_media_id"]
isOneToOne: false
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_character_versions_profile_character_id_fkey"
      columns: ["profile_character_id"]
isOneToOne: false
      referencedRelation: "profile_characters"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_characters": {
                  Row: {
                    "character_key": string,"created_at": string,"id": string,"is_active": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "character_key": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "character_key"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"qr_codes": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"quest_version_challenge_id": string | null,"quest_version_id": string,"quest_version_location_id": string | null,"target_type": Database["public"]['Enums']["qr_target_type"],"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"quest_version_challenge_id"?: string | null,"quest_version_id": string,"quest_version_location_id"?: string | null,"target_type": Database["public"]['Enums']["qr_target_type"],"token_hash": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"quest_version_challenge_id"?: string | null,"quest_version_id"?: string,"quest_version_location_id"?: string | null,"target_type"?: Database["public"]['Enums']["qr_target_type"],"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "qr_codes_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "qr_codes_quest_version_id_quest_version_challenge_id_fkey"
      columns: ["quest_version_id","quest_version_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "qr_codes_quest_version_id_quest_version_location_id_fkey"
      columns: ["quest_version_id","quest_version_location_id"]
isOneToOne: false
      referencedRelation: "quest_version_locations"
      referencedColumns: ["quest_version_id","id"]
    }
                  ]
                },"quest_access_codes": {
                  Row: {
                    "access_code": string,"created_at": string,"id": string,"is_active": boolean,"quest_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"quest_id": string
                  }
                  Update: {
                    "access_code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"quest_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_access_codes_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_access_settings": {
                  Row: {
                    "allow_manual": boolean,"allow_qr": boolean,"quest_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_manual"?: boolean,"allow_qr"?: boolean,"quest_id": string,"updated_at"?: string
                  }
                  Update: {
                    "allow_manual"?: boolean,"allow_qr"?: boolean,"quest_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_access_settings_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: true
      referencedRelation: "quests"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_version_badges": {
                  Row: {
                    "badge_version_id": string,"display_order": number,"id": string,"is_active": boolean,"quest_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_version_id": string,"display_order"?: number,"id"?: string,"is_active"?: boolean,"quest_version_id": string
                  }
                  Update: {
                    "badge_version_id"?: string,"display_order"?: number,"id"?: string,"is_active"?: boolean,"quest_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_version_badges_badge_version_id_fkey"
      columns: ["badge_version_id"]
isOneToOne: false
      referencedRelation: "badge_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_badges_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_version_challenges": {
                  Row: {
                    "challenge_version_id": string,"display_order": number,"id": string,"is_mandatory": boolean,"quest_version_id": string,"quest_version_location_id": string | null,"starts_unlocked": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_version_id": string,"display_order"?: number,"id"?: string,"is_mandatory"?: boolean,"quest_version_id": string,"quest_version_location_id"?: string | null,"starts_unlocked"?: boolean
                  }
                  Update: {
                    "challenge_version_id"?: string,"display_order"?: number,"id"?: string,"is_mandatory"?: boolean,"quest_version_id"?: string,"quest_version_location_id"?: string | null,"starts_unlocked"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_version_challenges_challenge_version_id_fkey"
      columns: ["challenge_version_id"]
isOneToOne: false
      referencedRelation: "challenge_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_challenges_challenge_version_id_fkey1"
      columns: ["challenge_version_id"]
isOneToOne: false
      referencedRelation: "challenge_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_challenges_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_challenges_quest_version_id_quest_version_lo_fkey"
      columns: ["quest_version_id","quest_version_location_id"]
isOneToOne: false
      referencedRelation: "quest_version_locations"
      referencedColumns: ["quest_version_id","id"]
    }
                  ]
                },"quest_version_locations": {
                  Row: {
                    "display_order": number,"id": string,"location_version_id": string,"quest_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_order"?: number,"id"?: string,"location_version_id": string,"quest_version_id": string
                  }
                  Update: {
                    "display_order"?: number,"id"?: string,"location_version_id"?: string,"quest_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_version_locations_location_version_id_fkey"
      columns: ["location_version_id"]
isOneToOne: false
      referencedRelation: "location_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_locations_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_version_profile_characteristics": {
                  Row: {
                    "characteristic_id": string,"minimum_normalized_score": number | null,"profile_character_version_id": string,"quest_version_id": string,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "characteristic_id": string,"minimum_normalized_score"?: number | null,"profile_character_version_id": string,"quest_version_id": string,"weight"?: number
                  }
                  Update: {
                    "characteristic_id"?: string,"minimum_normalized_score"?: number | null,"profile_character_version_id"?: string,"quest_version_id"?: string,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_version_profile_charact_quest_version_id_profile_cha_fkey"
      columns: ["quest_version_id","profile_character_version_id"]
isOneToOne: false
      referencedRelation: "quest_version_profile_rules"
      referencedColumns: ["quest_version_id","profile_character_version_id"]
    },{
      foreignKeyName: "quest_version_profile_characteristics_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_version_profile_rules": {
                  Row: {
                    "display_priority": number,"is_fallback": boolean,"profile_character_version_id": string,"quest_version_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "display_priority"?: number,"is_fallback"?: boolean,"profile_character_version_id": string,"quest_version_id": string
                  }
                  Update: {
                    "display_priority"?: number,"is_fallback"?: boolean,"profile_character_version_id"?: string,"quest_version_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_version_profile_rules_profile_character_version_id_fkey"
      columns: ["profile_character_version_id"]
isOneToOne: false
      referencedRelation: "profile_character_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_profile_rules_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_version_profiles": {
                  Row: {
                    "calculated_at": string,"profile_character_version_id": string,"quest_version_id": string,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calculated_at"?: string,"profile_character_version_id": string,"quest_version_id": string,"session_id": string
                  }
                  Update: {
                    "calculated_at"?: string,"profile_character_version_id"?: string,"quest_version_id"?: string,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_version_profiles_profile_character_version_id_fkey"
      columns: ["profile_character_version_id"]
isOneToOne: false
      referencedRelation: "profile_character_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_profiles_quest_version_id_profile_character__fkey"
      columns: ["quest_version_id","profile_character_version_id"]
isOneToOne: false
      referencedRelation: "quest_version_profile_rules"
      referencedColumns: ["quest_version_id","profile_character_version_id"]
    },{
      foreignKeyName: "quest_version_profiles_session_id_fkey"
      columns: ["session_id"]
isOneToOne: true
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_version_profiles_session_id_quest_version_id_fkey"
      columns: ["session_id","quest_version_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id","quest_version_id"]
    }
                  ]
                },"quest_version_translations": {
                  Row: {
                    "description": string,"introduction": string,"language_code": string,"quest_version_id": string,"starting_instructions": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string,"introduction"?: string,"language_code": string,"quest_version_id": string,"starting_instructions"?: string,"title": string
                  }
                  Update: {
                    "description"?: string,"introduction"?: string,"language_code"?: string,"quest_version_id"?: string,"starting_instructions"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_version_translations_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"quest_versions": {
                  Row: {
                    "cover_media_id": string | null,"created_at": string,"created_by": string | null,"ends_at": string | null,"estimated_duration_minutes": number | null,"id": string,"published_at": string | null,"quest_id": string,"starts_at": string | null,"status": string,"version_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_media_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"estimated_duration_minutes"?: number | null,"id"?: string,"published_at"?: string | null,"quest_id": string,"starts_at"?: string | null,"status"?: string,"version_number": number
                  }
                  Update: {
                    "cover_media_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"estimated_duration_minutes"?: number | null,"id"?: string,"published_at"?: string | null,"quest_id"?: string,"starts_at"?: string | null,"status"?: string,"version_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quest_versions_cover_media_id_fkey"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "media_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quest_versions_quest_id_fkey"
      columns: ["quest_id"]
isOneToOne: false
      referencedRelation: "quests"
      referencedColumns: ["id"]
    }
                  ]
                },"quests": {
                  Row: {
                    "created_at": string,"created_by": string | null,"current_published_version_id": string | null,"id": string,"is_published": boolean,"quest_key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"current_published_version_id"?: string | null,"id"?: string,"is_published"?: boolean,"quest_key": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"current_published_version_id"?: string | null,"id"?: string,"is_published"?: boolean,"quest_key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quests_current_published_version_fk"
      columns: ["id","current_published_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["quest_id","id"]
    }
                  ]
                },"session_characteristic_scores": {
                  Row: {
                    "characteristic_id": string,"max_possible_score": number,"session_id": string,"total_score": number
                  }
                  ComputedFields: never
                  Insert: {
                    "characteristic_id": string,"max_possible_score"?: number,"session_id": string,"total_score"?: number
                  }
                  Update: {
                    "characteristic_id"?: string,"max_possible_score"?: number,"session_id"?: string,"total_score"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_characteristic_scores_characteristic_id_fkey"
      columns: ["characteristic_id"]
isOneToOne: false
      referencedRelation: "characteristics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "session_characteristic_scores_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"session_location_discoveries": {
                  Row: {
                    "discovered_at": string,"quest_version_id": string,"quest_version_location_id": string,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "discovered_at"?: string,"quest_version_id": string,"quest_version_location_id": string,"session_id": string
                  }
                  Update: {
                    "discovered_at"?: string,"quest_version_id"?: string,"quest_version_location_id"?: string,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_location_discoveries_quest_version_id_quest_versio_fkey"
      columns: ["quest_version_id","quest_version_location_id"]
isOneToOne: false
      referencedRelation: "quest_version_locations"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "session_location_discoveries_session_id_quest_version_id_fkey"
      columns: ["session_id","quest_version_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id","quest_version_id"]
    }
                  ]
                },"session_progress": {
                  Row: {
                    "completed_at": string | null,"quest_version_challenge_id": string,"quest_version_id": string,"session_id": string,"unlocked_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"quest_version_challenge_id": string,"quest_version_id": string,"session_id": string,"unlocked_at"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"quest_version_challenge_id"?: string,"quest_version_id"?: string,"session_id"?: string,"unlocked_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_progress_quest_version_id_quest_version_challenge__fkey"
      columns: ["quest_version_id","quest_version_challenge_id"]
isOneToOne: false
      referencedRelation: "quest_version_challenges"
      referencedColumns: ["quest_version_id","id"]
    },{
      foreignKeyName: "session_progress_session_id_quest_version_id_fkey"
      columns: ["session_id","quest_version_id"]
isOneToOne: false
      referencedRelation: "visitor_sessions"
      referencedColumns: ["id","quest_version_id"]
    }
                  ]
                },"visitor_sessions": {
                  Row: {
                    "auth_user_id": string,"completed_at": string | null,"expires_at": string,"family_name": string | null,"id": string,"is_preview": boolean,"quest_version_id": string,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id": string,"completed_at"?: string | null,"expires_at"?: string,"family_name"?: string | null,"id"?: string,"is_preview"?: boolean,"quest_version_id": string,"started_at"?: string
                  }
                  Update: {
                    "auth_user_id"?: string,"completed_at"?: string | null,"expires_at"?: string,"family_name"?: string | null,"id"?: string,"is_preview"?: boolean,"quest_version_id"?: string,"started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visitor_sessions_quest_version_id_fkey"
      columns: ["quest_version_id"]
isOneToOne: false
      referencedRelation: "quest_versions"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "aggregate_and_cleanup_expired_visitor_sessions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
            "award_eligible_session_badges":
{ Args: { "_session_id": string }; Returns: string[]
                           },
"begin_diploma_email_delivery":
{ Args: { "_session_id": string }; Returns: string
                           },
"unlock_challenge_by_qr":
{ Args: { "_quest_version_challenge_id": string,"_session_id": string }; Returns: boolean
                           },
"calculate_session_profile":
{ Args: { "_session_id": string }; Returns: string
                           },
"complete_visitor_session":
{ Args: { "_session_id": string }; Returns: {
              "awarded_badge_ids": (string)[],"profile_character_version_id": string
            }[]
                           },
"consume_quest_access_attempt":
{ Args: { "_auth_user_id": string }; Returns: boolean
                           },
"discover_quest_location":
{ Args: { "_quest_version_location_id": string,"_session_id": string }; Returns: {
              "awarded_badge_ids": (string)[],"was_new": boolean
            }[]
                           },
"duplicate_badge_version":
{ Args: { "_badge_version_id": string }; Returns: string
                           },
"duplicate_challenge_version":
{ Args: { "_challenge_version_id": string }; Returns: string
                           },
"duplicate_location_version":
{ Args: { "_location_version_id": string }; Returns: string
                           },
"duplicate_profile_character_version":
{ Args: { "_profile_character_version_id": string }; Returns: string
                           },
"duplicate_quest":
{ Args: { "_new_access_code"?: string,"_new_quest_key": string,"_source_quest_id": string }; Returns: string
                           },
"duplicate_quest_version":
{ Args: { "_quest_version_id": string }; Returns: string
                           },
"is_session_complete":
{ Args: { "_session_id": string }; Returns: boolean
                           },
"publish_quest_version":
{ Args: { "_quest_version_id": string }; Returns: string
                           },
"recalculate_session_scores":
{ Args: { "_session_id": string }; Returns: undefined
                           },
"session_badge_is_eligible":
{ Args: { "_quest_version_badge_id": string,"_session_id": string }; Returns: boolean
                           },
"start_visitor_session":
{ Args: { "_auth_user_id": string,"_family_name"?: string,"_quest_version_id": string }; Returns: string
                           },
"submit_challenge_answer":
{ Args: { "_answer_id": string,"_quest_version_challenge_id": string,"_session_id": string }; Returns: {
              "awarded_badge_ids": (string)[],"response_id": string
            }[]
                           },
"unlock_available_challenges":
{ Args: { "_session_id": string }; Returns: number
                           }
          }
          Enums: {
            "badge_category": "challenge"|"location"|"quest_completion"|"special","badge_condition_type": "challenge_count"|"location_count"|"all_required_challenges"|"specific_challenge"|"specific_location"|"characteristic_minimum","challenge_type": "multiple_choice"|"dilemma"|"true_false","qr_target_type": "location"|"challenge"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "badge_category": ["challenge", "location", "quest_completion", "special"],"badge_condition_type": ["challenge_count", "location_count", "all_required_challenges", "specific_challenge", "specific_location", "characteristic_minimum"],"challenge_type": ["multiple_choice", "dilemma", "true_false"],"qr_target_type": ["location", "challenge"]
          }
        }
} as const
