import type { Request, Response, NextFunction } from "express";
import { EmployeeService } from "./employee.service.js";
import {
  createEmployeeSchema,
  provisionEmployeeAccountSchema,
  updateEmployeeSchema,
  updateOwnProfileSchema,
  deactivateEmployeeSchema,
  listEmployeesQuerySchema,
} from "./employee.validation.js";

function paramStr(param: string | string[] | undefined): string {
  if (Array.isArray(param)) return param[0] || "";
  return param || "";
}

export class EmployeeController {
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const query = listEmployeesQuerySchema.parse(req.query);

      const result = await EmployeeService.listEmployees(companyId, query, req.scopeContext!);

      res.status(200).json({
        success: true,
        message: "Employees retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employee = await EmployeeService.getMyProfile(companyId, req.user!.id);

      res.status(200).json({
        success: true,
        message: "Personal employee profile retrieved successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const input = updateOwnProfileSchema.parse(req.body);
      const employee = await EmployeeService.updateMyProfile(companyId, req.user!.id, input);

      res.status(200).json({
        success: true,
        message: "Contact details updated successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employeeId = paramStr(req.params.id);

      const employee = await EmployeeService.getEmployeeById(
        companyId,
        employeeId,
        req.scopeContext!
      );

      res.status(200).json({
        success: true,
        message: "Employee retrieved successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const validatedInput = createEmployeeSchema.parse(req.body);

      const employee = await EmployeeService.createEmployee(
        companyId,
        validatedInput,
        req.user!
      );

      res.status(201).json({
        success: true,
        message: "Employee created successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async provisionAccount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employeeId = paramStr(req.params.id);
      const validatedInput = provisionEmployeeAccountSchema.parse(req.body);

      const employee = await EmployeeService.provisionEmployeeAccount(
        companyId,
        employeeId,
        validatedInput,
        req.user!
      );

      res.status(201).json({
        success: true,
        message: "Employee login account provisioned successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employeeId = paramStr(req.params.id);
      const validatedInput = updateEmployeeSchema.parse(req.body);

      const employee = await EmployeeService.updateEmployee(
        companyId,
        employeeId,
        validatedInput,
        req.user!
      );

      res.status(200).json({
        success: true,
        message: "Employee updated successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async deactivate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employeeId = paramStr(req.params.id);
      const { reason } = deactivateEmployeeSchema.parse(req.body);

      const employee = await EmployeeService.deactivateEmployee(
        companyId,
        employeeId,
        reason,
        req.user!
      );

      res.status(200).json({
        success: true,
        message: "Employee deactivated successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async activate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employeeId = paramStr(req.params.id);

      const employee = await EmployeeService.activateEmployee(
        companyId,
        employeeId,
        req.user!
      );

      res.status(200).json({
        success: true,
        message: "Employee activated successfully",
        data: { employee },
      });
    } catch (error) {
      next(error);
    }
  }

  static async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employeeId = paramStr(req.params.id);

      const result = await EmployeeService.deleteEmployee(
        companyId,
        employeeId,
        req.user!
      );

      res.status(200).json({
        success: true,
        message: "Employee deleted successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  static async getHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const employeeId = paramStr(req.params.id);

      const history = await EmployeeService.getEmployeeHistory(companyId, employeeId);

      res.status(200).json({
        success: true,
        message: "Employment history retrieved successfully",
        data: { history },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getHierarchy(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const companyId = req.user!.companyId;
      const result = await EmployeeService.getSupervisorsHierarchy(companyId, req.scopeContext!);

      res.status(200).json({
        success: true,
        message: "Supervisor hierarchy retrieved successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
