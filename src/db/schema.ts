/**
 * Schema Drizzle — espelho TIPADO de db/migrations/*.sql.
 *
 * O SQL é a fonte de verdade (triggers, views e funções não cabem num ORM).
 * Este arquivo só descreve as colunas para as consultas ficarem tipadas.
 * Mudou uma tabela? Escreva a migration SQL e ajuste aqui.
 *
 * Os tipos de coluna imitam o que a UI já espera:
 *   - numeric      → number (dinheiro; os cálculos usam Number() de qualquer forma)
 *   - timestamptz  → string ISO 8601
 *   - date         → string 'YYYY-MM-DD' (data de calendário, sem fuso)
 */

import {
  bigint,
  boolean,
  customType,
  date,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  pgView,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { Json } from '@/types/database.types'

/* -------------------------------------------------------------------------- */
/*                               Tipos de coluna                               */
/* -------------------------------------------------------------------------- */

/** timestamptz como string ISO — o driver devolve Date; a UI trabalha com string. */
const timestamptz = customType<{ data: string; driverData: string | Date }>({
  dataType: () => 'timestamp with time zone',
  fromDriver: (value) => new Date(value).toISOString(),
  toDriver: (value) => value,
})

const money = (name: string) => numeric(name, { mode: 'number' })

/* -------------------------------------------------------------------------- */
/*                                    Enums                                    */
/* -------------------------------------------------------------------------- */

export const userRole = pgEnum('user_role', ['admin', 'driver'])
export const tripStatus = pgEnum('trip_status', [
  'scheduled',
  'boarding',
  'in_progress',
  'completed',
  'cancelled',
])
export const boardingStatus = pgEnum('boarding_status', ['pending', 'boarded', 'absent', 'cancelled'])
export const paymentMethod = pgEnum('payment_method', ['pix', 'cash', 'card', 'pending'])
export const transactionType = pgEnum('transaction_type', ['income', 'expense'])
export const checkinMethod = pgEnum('checkin_method', ['manual', 'qrcode'])

/* -------------------------------------------------------------------------- */
/*                                   Tabelas                                   */
/* -------------------------------------------------------------------------- */

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  auth_user_id: text('auth_user_id').notNull(),
  full_name: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  role: userRole('role').notNull().default('driver'),
  avatar_url: text('avatar_url'),
  is_active: boolean('is_active').notNull().default(true),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
})

export const drivers = pgTable('drivers', {
  id: uuid('id').primaryKey().defaultRandom(),
  profile_id: uuid('profile_id').notNull(),
  cpf: text('cpf'),
  birth_date: date('birth_date'),
  cnh_number: text('cnh_number'),
  cnh_category: text('cnh_category'),
  cnh_expires_at: date('cnh_expires_at'),
  cnh_file_path: text('cnh_file_path'),
  notes: text('notes'),
  is_active: boolean('is_active').notNull().default(true),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
  deleted_at: timestamptz('deleted_at'),
})

export const vehicles = pgTable('vehicles', {
  id: uuid('id').primaryKey().defaultRandom(),
  plate: text('plate').notNull(),
  brand: text('brand').notNull(),
  model: text('model').notNull(),
  year: smallint('year'),
  color: text('color'),
  capacity: smallint('capacity').notNull(),
  renavam: text('renavam'),
  chassis: text('chassis'),
  notes: text('notes'),
  is_active: boolean('is_active').notNull().default(true),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
  deleted_at: timestamptz('deleted_at'),
})

export const vehicleDocuments = pgTable('vehicle_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  vehicle_id: uuid('vehicle_id').notNull(),
  type: text('type').notNull(),
  file_path: text('file_path').notNull(),
  expires_at: date('expires_at'),
  created_by: uuid('created_by'),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
})

export const routes = pgTable('routes', {
  id: uuid('id').primaryKey().defaultRandom(),
  origin_city: text('origin_city').notNull(),
  origin_state: text('origin_state').notNull(),
  destination_city: text('destination_city').notNull(),
  destination_state: text('destination_state').notNull(),
  // Coluna gerada no banco — nunca é escrita pela aplicação.
  name: text('name').notNull().generatedAlwaysAs(sql`origin_city || ' → ' || destination_city`),
  distance_km: money('distance_km'),
  duration_minutes: integer('duration_minutes'),
  default_price: money('default_price').notNull().default(0),
  is_active: boolean('is_active').notNull().default(true),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
  deleted_at: timestamptz('deleted_at'),
})

export const passengers = pgTable('passengers', {
  id: uuid('id').primaryKey().defaultRandom(),
  full_name: text('full_name').notNull(),
  phone: text('phone').notNull(),
  cpf: text('cpf'),
  city: text('city').notNull(),
  address: text('address'),
  birth_date: date('birth_date'),
  notes: text('notes'),
  document_file_path: text('document_file_path'),
  created_by: uuid('created_by'),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
  deleted_at: timestamptz('deleted_at'),
})

export const trips = pgTable('trips', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Preenchidos pelo trigger trip_defaults quando omitidos.
  code: text('code').notNull().default(sql`null`),
  route_id: uuid('route_id').notNull(),
  vehicle_id: uuid('vehicle_id').notNull(),
  driver_id: uuid('driver_id').notNull(),
  departure_at: timestamptz('departure_at').notNull(),
  arrival_at: timestamptz('arrival_at'),
  started_at: timestamptz('started_at'),
  finished_at: timestamptz('finished_at'),
  status: tripStatus('status').notNull().default('scheduled'),
  seats_total: smallint('seats_total').notNull().default(sql`null`),
  notes: text('notes'),
  created_by: uuid('created_by'),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
  deleted_at: timestamptz('deleted_at'),
})

export const tripPassengers = pgTable('trip_passengers', {
  id: uuid('id').primaryKey().defaultRandom(),
  trip_id: uuid('trip_id').notNull(),
  passenger_id: uuid('passenger_id').notNull(),
  seat_number: smallint('seat_number'),
  price: money('price').notNull().default(0),
  payment_method: paymentMethod('payment_method').notNull().default('pending'),
  boarding_status: boardingStatus('boarding_status').notNull().default('pending'),
  boarded_at: timestamptz('boarded_at'),
  boarded_by: uuid('boarded_by'),
  pickup_point: text('pickup_point'),
  notes: text('notes'),
  created_by: uuid('created_by'),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
})

export const checkins = pgTable('checkins', {
  id: uuid('id').primaryKey().defaultRandom(),
  trip_passenger_id: uuid('trip_passenger_id').notNull(),
  previous_status: boardingStatus('previous_status'),
  status: boardingStatus('status').notNull(),
  method: checkinMethod('method').notNull().default('manual'),
  client_event_id: uuid('client_event_id'),
  created_by: uuid('created_by'),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
})

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  type: transactionType('type').notNull(),
  color: text('color').notNull().default('#64748b'),
  icon: text('icon'),
  is_system: boolean('is_system').notNull().default(false),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
})

export const transactions = pgTable('transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  type: transactionType('type').notNull(),
  category_id: uuid('category_id').notNull(),
  description: text('description').notNull(),
  amount: money('amount').notNull(),
  occurred_on: date('occurred_on').notNull(),
  payment_method: paymentMethod('payment_method'),
  trip_id: uuid('trip_id'),
  trip_passenger_id: uuid('trip_passenger_id'),
  attachment_path: text('attachment_path'),
  is_auto: boolean('is_auto').notNull().default(false),
  is_settled: boolean('is_settled').notNull().default(true),
  created_by: uuid('created_by'),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
  updated_at: timestamptz('updated_at').notNull().default(sql`now()`),
  deleted_at: timestamptz('deleted_at'),
})

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  user_id: uuid('user_id').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  link: text('link'),
  read_at: timestamptz('read_at'),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
})

export const activityLogs = pgTable('activity_logs', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  actor_id: uuid('actor_id'),
  table_name: text('table_name').notNull(),
  record_id: uuid('record_id'),
  action: text('action').$type<'INSERT' | 'UPDATE' | 'DELETE'>().notNull(),
  old_data: jsonb('old_data').$type<Json>(),
  new_data: jsonb('new_data').$type<Json>(),
  created_at: timestamptz('created_at').notNull().default(sql`now()`),
})

/* -------------------------------------------------------------------------- */
/*                         Views (definidas no SQL)                            */
/* -------------------------------------------------------------------------- */

export const vTripDetails = pgView('v_trip_details', {
  id: uuid('id').notNull(),
  code: text('code').notNull().default(sql`null`),
  departure_at: timestamptz('departure_at').notNull(),
  arrival_at: timestamptz('arrival_at'),
  started_at: timestamptz('started_at'),
  finished_at: timestamptz('finished_at'),
  status: tripStatus('status').notNull(),
  seats_total: smallint('seats_total').notNull(),
  notes: text('notes'),
  created_at: timestamptz('created_at').notNull(),
  route_id: uuid('route_id').notNull(),
  route_name: text('route_name').notNull(),
  origin_city: text('origin_city').notNull(),
  origin_state: text('origin_state').notNull(),
  destination_city: text('destination_city').notNull(),
  destination_state: text('destination_state').notNull(),
  distance_km: money('distance_km'),
  duration_minutes: integer('duration_minutes'),
  route_default_price: money('route_default_price').notNull(),
  vehicle_id: uuid('vehicle_id').notNull(),
  vehicle_plate: text('vehicle_plate').notNull(),
  vehicle_brand: text('vehicle_brand').notNull(),
  vehicle_model: text('vehicle_model').notNull(),
  driver_id: uuid('driver_id').notNull(),
  driver_profile_id: uuid('driver_profile_id').notNull(),
  driver_name: text('driver_name').notNull(),
  driver_phone: text('driver_phone'),
  driver_avatar_url: text('driver_avatar_url'),
  passengers_count: integer('passengers_count').notNull(),
  boarded_count: integer('boarded_count').notNull(),
  absent_count: integer('absent_count').notNull(),
  revenue: money('revenue').notNull(),
  pending_amount: money('pending_amount').notNull(),
  seats_available: integer('seats_available').notNull(),
}).existing()

export const vTripPassengerDetails = pgView('v_trip_passenger_details', {
  id: uuid('id').notNull(),
  trip_id: uuid('trip_id').notNull(),
  passenger_id: uuid('passenger_id').notNull(),
  seat_number: smallint('seat_number'),
  price: money('price').notNull(),
  payment_method: paymentMethod('payment_method').notNull(),
  boarding_status: boardingStatus('boarding_status').notNull(),
  boarded_at: timestamptz('boarded_at'),
  pickup_point: text('pickup_point'),
  notes: text('notes'),
  created_at: timestamptz('created_at').notNull(),
  full_name: text('full_name').notNull(),
  phone: text('phone').notNull(),
  cpf: text('cpf'),
  city: text('city').notNull(),
  address: text('address'),
  document_file_path: text('document_file_path'),
}).existing()

export const vFinancialMonthly = pgView('v_financial_monthly', {
  month: date('month').notNull(),
  income: money('income'),
  income_settled: money('income_settled'),
  expense: money('expense'),
  profit: money('profit').notNull(),
}).existing()

export const vFinancialByCategory = pgView('v_financial_by_category', {
  month: date('month').notNull(),
  category_id: uuid('category_id').notNull(),
  category_name: text('category_name').notNull(),
  type: transactionType('type').notNull(),
  color: text('color').notNull(),
  total: money('total').notNull(),
  entries: integer('entries').notNull(),
}).existing()

export const vDashboardAdmin = pgView('v_dashboard_admin', {
  trips_today: integer('trips_today').notNull(),
  trips_in_progress: integer('trips_in_progress').notNull(),
  passengers_today: integer('passengers_today').notNull(),
  revenue_today: money('revenue_today').notNull(),
  revenue_month: money('revenue_month').notNull(),
  expense_month: money('expense_month').notNull(),
  profit_month: money('profit_month').notNull(),
  receivable: money('receivable').notNull(),
  passengers_month: integer('passengers_month').notNull(),
  drivers_on_road: integer('drivers_on_road').notNull(),
}).existing()

export const vDriverDetails = pgView('v_driver_details', {
  id: uuid('id').notNull(),
  profile_id: uuid('profile_id').notNull(),
  cpf: text('cpf'),
  birth_date: date('birth_date'),
  cnh_number: text('cnh_number'),
  cnh_category: text('cnh_category'),
  cnh_expires_at: date('cnh_expires_at'),
  cnh_file_path: text('cnh_file_path'),
  notes: text('notes'),
  is_active: boolean('is_active').notNull(),
  created_at: timestamptz('created_at').notNull(),
  full_name: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  avatar_url: text('avatar_url'),
  cnh_expired: boolean('cnh_expired').notNull(),
  cnh_expiring_soon: boolean('cnh_expiring_soon').notNull(),
  trips_count: integer('trips_count').notNull(),
  next_departure_at: timestamptz('next_departure_at'),
}).existing()
