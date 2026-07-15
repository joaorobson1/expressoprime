/**
 * Tipos do schema `public`.
 *
 * Escrito à mão a partir das migrations. Assim que o banco estiver acessível
 * pelo CLI, `npm run db:types` substitui este arquivo pela versão gerada —
 * que é a fonte de verdade.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

/* -------------------------------------------------------------------------- */
/*                                    Enums                                    */
/* -------------------------------------------------------------------------- */

type EnumDefs = {
  user_role: 'admin' | 'driver'
  trip_status: 'scheduled' | 'boarding' | 'in_progress' | 'completed' | 'cancelled'
  boarding_status: 'pending' | 'boarded' | 'absent' | 'cancelled'
  payment_method: 'pix' | 'cash' | 'card' | 'pending'
  transaction_type: 'income' | 'expense'
  checkin_method: 'manual' | 'qrcode'
}

/* -------------------------------------------------------------------------- */
/*                                   Tabelas                                   */
/* -------------------------------------------------------------------------- */

type TableDefs = {
  profiles: {
    Row: {
      id: string
      full_name: string
      email: string
      phone: string | null
      role: EnumDefs['user_role']
      avatar_url: string | null
      is_active: boolean
      created_at: string
      updated_at: string
    }
    Insert: {
      id: string
      full_name: string
      email: string
      phone?: string | null
      role?: EnumDefs['user_role']
      avatar_url?: string | null
      is_active?: boolean
    }
    Update: {
      full_name?: string
      email?: string
      phone?: string | null
      role?: EnumDefs['user_role']
      avatar_url?: string | null
      is_active?: boolean
    }
  }

  drivers: {
    Row: {
      id: string
      profile_id: string
      cpf: string | null
      birth_date: string | null
      cnh_number: string | null
      cnh_category: string | null
      cnh_expires_at: string | null
      cnh_file_path: string | null
      notes: string | null
      is_active: boolean
      created_at: string
      updated_at: string
      deleted_at: string | null
    }
    Insert: {
      id?: string
      profile_id: string
      cpf?: string | null
      birth_date?: string | null
      cnh_number?: string | null
      cnh_category?: string | null
      cnh_expires_at?: string | null
      cnh_file_path?: string | null
      notes?: string | null
      is_active?: boolean
    }
    Update: {
      cpf?: string | null
      birth_date?: string | null
      cnh_number?: string | null
      cnh_category?: string | null
      cnh_expires_at?: string | null
      cnh_file_path?: string | null
      notes?: string | null
      is_active?: boolean
      deleted_at?: string | null
    }
  }

  vehicles: {
    Row: {
      id: string
      plate: string
      brand: string
      model: string
      year: number | null
      color: string | null
      capacity: number
      renavam: string | null
      chassis: string | null
      notes: string | null
      is_active: boolean
      created_at: string
      updated_at: string
      deleted_at: string | null
    }
    Insert: {
      id?: string
      plate: string
      brand: string
      model: string
      year?: number | null
      color?: string | null
      capacity: number
      renavam?: string | null
      chassis?: string | null
      notes?: string | null
      is_active?: boolean
    }
    Update: {
      plate?: string
      brand?: string
      model?: string
      year?: number | null
      color?: string | null
      capacity?: number
      renavam?: string | null
      chassis?: string | null
      notes?: string | null
      is_active?: boolean
      deleted_at?: string | null
    }
  }

  vehicle_documents: {
    Row: {
      id: string
      vehicle_id: string
      type: string
      file_path: string
      expires_at: string | null
      created_by: string | null
      created_at: string
    }
    Insert: {
      id?: string
      vehicle_id: string
      type: string
      file_path: string
      expires_at?: string | null
      created_by?: string | null
    }
    Update: {
      type?: string
      file_path?: string
      expires_at?: string | null
    }
  }

  routes: {
    Row: {
      id: string
      origin_city: string
      origin_state: string
      destination_city: string
      destination_state: string
      /** Coluna gerada pelo banco: "Montes Claros → Belo Horizonte". */
      name: string
      distance_km: number | null
      duration_minutes: number | null
      default_price: number
      is_active: boolean
      created_at: string
      updated_at: string
      deleted_at: string | null
    }
    Insert: {
      id?: string
      origin_city: string
      origin_state: string
      destination_city: string
      destination_state: string
      distance_km?: number | null
      duration_minutes?: number | null
      default_price?: number
      is_active?: boolean
    }
    Update: {
      origin_city?: string
      origin_state?: string
      destination_city?: string
      destination_state?: string
      distance_km?: number | null
      duration_minutes?: number | null
      default_price?: number
      is_active?: boolean
      deleted_at?: string | null
    }
  }

  passengers: {
    Row: {
      id: string
      full_name: string
      phone: string
      cpf: string | null
      city: string
      address: string | null
      birth_date: string | null
      notes: string | null
      document_file_path: string | null
      created_by: string | null
      created_at: string
      updated_at: string
      deleted_at: string | null
    }
    Insert: {
      id?: string
      full_name: string
      phone: string
      cpf?: string | null
      city: string
      address?: string | null
      birth_date?: string | null
      notes?: string | null
      document_file_path?: string | null
      created_by?: string | null
    }
    Update: {
      full_name?: string
      phone?: string
      cpf?: string | null
      city?: string
      address?: string | null
      birth_date?: string | null
      notes?: string | null
      document_file_path?: string | null
      deleted_at?: string | null
    }
  }

  trips: {
    Row: {
      id: string
      code: string
      route_id: string
      vehicle_id: string
      driver_id: string
      departure_at: string
      arrival_at: string | null
      status: EnumDefs['trip_status']
      seats_total: number
      notes: string | null
      created_by: string | null
      created_at: string
      updated_at: string
      deleted_at: string | null
    }
    Insert: {
      id?: string
      /** Gerado pelo trigger (EP-XXXXX) — não envie. */
      code?: string
      route_id: string
      vehicle_id: string
      driver_id: string
      departure_at: string
      arrival_at?: string | null
      status?: EnumDefs['trip_status']
      /** Omitido: o trigger herda a capacidade do veículo. */
      seats_total?: number
      notes?: string | null
      created_by?: string | null
    }
    Update: {
      route_id?: string
      vehicle_id?: string
      driver_id?: string
      departure_at?: string
      arrival_at?: string | null
      status?: EnumDefs['trip_status']
      seats_total?: number
      notes?: string | null
      deleted_at?: string | null
    }
  }

  trip_passengers: {
    Row: {
      id: string
      trip_id: string
      passenger_id: string
      seat_number: number | null
      price: number
      payment_method: EnumDefs['payment_method']
      boarding_status: EnumDefs['boarding_status']
      boarded_at: string | null
      boarded_by: string | null
      pickup_point: string | null
      notes: string | null
      created_by: string | null
      created_at: string
      updated_at: string
    }
    Insert: {
      id?: string
      trip_id: string
      passenger_id: string
      seat_number?: number | null
      price?: number
      payment_method?: EnumDefs['payment_method']
      boarding_status?: EnumDefs['boarding_status']
      pickup_point?: string | null
      notes?: string | null
      created_by?: string | null
    }
    Update: {
      seat_number?: number | null
      price?: number
      payment_method?: EnumDefs['payment_method']
      boarding_status?: EnumDefs['boarding_status']
      pickup_point?: string | null
      notes?: string | null
    }
  }

  /** Log de embarque. Escrito APENAS pelo trigger — não há policy de INSERT. */
  checkins: {
    Row: {
      id: string
      trip_passenger_id: string
      previous_status: EnumDefs['boarding_status'] | null
      status: EnumDefs['boarding_status']
      method: EnumDefs['checkin_method']
      client_event_id: string | null
      created_by: string | null
      created_at: string
    }
    Insert: Record<string, never>
    Update: Record<string, never>
  }

  categories: {
    Row: {
      id: string
      name: string
      type: EnumDefs['transaction_type']
      color: string
      icon: string | null
      is_system: boolean
      created_at: string
      updated_at: string
    }
    Insert: {
      id?: string
      name: string
      type: EnumDefs['transaction_type']
      color?: string
      icon?: string | null
      is_system?: boolean
    }
    Update: {
      name?: string
      color?: string
      icon?: string | null
    }
  }

  transactions: {
    Row: {
      id: string
      type: EnumDefs['transaction_type']
      category_id: string
      description: string
      amount: number
      occurred_on: string
      payment_method: EnumDefs['payment_method'] | null
      trip_id: string | null
      trip_passenger_id: string | null
      attachment_path: string | null
      /** true = gerado pelo trigger de receita de passagem. Não editável na UI. */
      is_auto: boolean
      is_settled: boolean
      created_by: string | null
      created_at: string
      updated_at: string
      deleted_at: string | null
    }
    Insert: {
      id?: string
      type: EnumDefs['transaction_type']
      category_id: string
      description: string
      amount: number
      occurred_on?: string
      payment_method?: EnumDefs['payment_method'] | null
      trip_id?: string | null
      attachment_path?: string | null
      is_settled?: boolean
      created_by?: string | null
    }
    Update: {
      type?: EnumDefs['transaction_type']
      category_id?: string
      description?: string
      amount?: number
      occurred_on?: string
      payment_method?: EnumDefs['payment_method'] | null
      trip_id?: string | null
      attachment_path?: string | null
      is_settled?: boolean
      deleted_at?: string | null
    }
  }

  notifications: {
    Row: {
      id: string
      user_id: string
      title: string
      body: string | null
      link: string | null
      read_at: string | null
      created_at: string
    }
    Insert: {
      id?: string
      user_id: string
      title: string
      body?: string | null
      link?: string | null
    }
    Update: { read_at?: string | null }
  }

  /** Auditoria. Escrita APENAS pelo trigger `tg_audit`; o admin só lê. */
  activity_logs: {
    Row: {
      id: number
      actor_id: string | null
      table_name: string
      record_id: string | null
      action: 'INSERT' | 'UPDATE' | 'DELETE'
      old_data: Json | null
      new_data: Json | null
      created_at: string
    }
    Insert: Record<string, never>
    Update: Record<string, never>
  }
}

/* -------------------------------------------------------------------------- */
/*                                    Views                                    */
/* -------------------------------------------------------------------------- */

type ViewDefs = {
  v_trip_details: {
    Row: {
      id: string
      code: string
      departure_at: string
      arrival_at: string | null
      status: EnumDefs['trip_status']
      seats_total: number
      notes: string | null
      created_at: string
      route_id: string
      route_name: string
      origin_city: string
      origin_state: string
      destination_city: string
      destination_state: string
      distance_km: number | null
      duration_minutes: number | null
      vehicle_id: string
      vehicle_plate: string
      vehicle_brand: string
      vehicle_model: string
      driver_id: string
      driver_profile_id: string
      driver_name: string
      driver_phone: string | null
      driver_avatar_url: string | null
      passengers_count: number
      boarded_count: number
      absent_count: number
      revenue: number
      pending_amount: number
      seats_available: number
    }
  }

  v_trip_passenger_details: {
    Row: {
      id: string
      trip_id: string
      passenger_id: string
      seat_number: number | null
      price: number
      payment_method: EnumDefs['payment_method']
      boarding_status: EnumDefs['boarding_status']
      boarded_at: string | null
      pickup_point: string | null
      notes: string | null
      created_at: string
      full_name: string
      phone: string
      cpf: string | null
      city: string
      address: string | null
      document_file_path: string | null
    }
  }

  v_driver_details: {
    Row: {
      id: string
      profile_id: string
      cpf: string | null
      birth_date: string | null
      cnh_number: string | null
      cnh_category: string | null
      cnh_expires_at: string | null
      cnh_file_path: string | null
      notes: string | null
      is_active: boolean
      created_at: string
      full_name: string
      email: string
      phone: string | null
      avatar_url: string | null
      cnh_expired: boolean
      cnh_expiring_soon: boolean
      trips_count: number
      next_departure_at: string | null
    }
  }

  v_financial_monthly: {
    Row: {
      month: string
      income: number | null
      income_settled: number | null
      expense: number | null
      profit: number
    }
  }

  v_financial_by_category: {
    Row: {
      month: string
      category_id: string
      category_name: string
      type: EnumDefs['transaction_type']
      color: string
      total: number
      entries: number
    }
  }

  v_dashboard_admin: {
    Row: {
      trips_today: number
      trips_in_progress: number
      passengers_today: number
      revenue_today: number
      revenue_month: number
      expense_month: number
      profit_month: number
      receivable: number
      passengers_month: number
      drivers_on_road: number
    }
  }
}

/* -------------------------------------------------------------------------- */
/*                                  Functions                                  */
/* -------------------------------------------------------------------------- */

type FunctionDefs = {
  is_admin: { Args: Record<string, never>; Returns: boolean }
  current_driver_id: { Args: Record<string, never>; Returns: string | null }
  driver_owns_trip: { Args: { p_trip_id: string }; Returns: boolean }

  set_boarding_status: {
    Args: {
      p_trip_passenger_id: string
      p_status: EnumDefs['boarding_status']
      p_client_event_id?: string | null
      p_method?: EnumDefs['checkin_method']
    }
    Returns: TableDefs['trip_passengers']['Row']
  }

  add_passenger_to_trip: {
    Args: {
      p_trip_id: string
      p_full_name: string
      p_phone: string
      p_city: string
      p_price: number
      p_payment_method?: EnumDefs['payment_method']
      p_cpf?: string | null
      p_address?: string | null
      p_notes?: string | null
      p_pickup_point?: string | null
      p_seat_number?: number | null
    }
    Returns: TableDefs['trip_passengers']['Row']
  }

  global_search: {
    Args: { p_term: string; p_limit?: number }
    Returns: { kind: string; id: string; title: string; subtitle: string }[]
  }
}

/* -------------------------------------------------------------------------- */

/**
 * O postgrest-js exige `Relationships` em toda tabela e view — sem isso o
 * schema inteiro degrada para `never` e todas as queries perdem o tipo.
 * As nossas relações são declaradas explicitamente nos joins, então uma lista
 * vazia basta e evita repetir a chave 18 vezes.
 */
type WithRelationships<T> = { [K in keyof T]: T[K] & { Relationships: [] } }

export type Database = {
  public: {
    Tables: WithRelationships<TableDefs>
    Views: WithRelationships<ViewDefs>
    Functions: FunctionDefs
    Enums: EnumDefs
    CompositeTypes: { [_ in never]: never }
  }
}

/* -------------------------------------------------------------------------- */
/*                          Atalhos usados no domínio                          */
/* -------------------------------------------------------------------------- */

export type Tables<T extends keyof TableDefs> = TableDefs[T]['Row']
export type TablesInsert<T extends keyof TableDefs> = TableDefs[T]['Insert']
export type TablesUpdate<T extends keyof TableDefs> = TableDefs[T]['Update']
export type Views<T extends keyof ViewDefs> = ViewDefs[T]['Row']
export type Enums<T extends keyof EnumDefs> = EnumDefs[T]

export type UserRole = Enums<'user_role'>
export type TripStatus = Enums<'trip_status'>
export type BoardingStatus = Enums<'boarding_status'>
export type PaymentMethod = Enums<'payment_method'>
export type TransactionType = Enums<'transaction_type'>
export type CheckinMethod = Enums<'checkin_method'>
