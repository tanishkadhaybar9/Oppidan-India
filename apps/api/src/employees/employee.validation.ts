import { z } from "zod";
import { optionalUuid, nullableUuid } from "../utils/validation.js";

export const createEmployeeSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  employeeCode: z.string().trim().min(1).max(40),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(500).optional(),
  emergencyContact: z.string().trim().max(200).optional(),
  departmentId: optionalUuid,
  designationId: optionalUuid,
  supervisorId: optionalUuid,
  joiningDate: z.string().optional(),
});

export const updateEmployeeSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  emergencyContact: z.string().trim().max(200).nullable().optional(),
  departmentId: nullableUuid,
  designationId: nullableUuid,
  supervisorId: nullableUuid,
});

export const updateOwnProfileSchema = z.object({
  phone: z.string().trim().max(30).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  emergencyContact: z.string().trim().max(200).nullable().optional(),
});

export const deactivateEmployeeSchema = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
});

export const listEmployeesQuerySchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE", "PROBATION", "SUSPENDED", "TERMINATED"]).optional(),
  departmentId: optionalUuid,
  designationId: optionalUuid,
  search: z.string().max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(500).default(20),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileSchema>;
export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
