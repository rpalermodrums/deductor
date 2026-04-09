import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { TripService } from "~/services/trip";

const listTripsSchema = z.object({
  workspaceId: z.string(),
});

const updateTripSchema = z.object({
  id: z.string(),
  updates: z.object({
    primaryPurpose: z.string().optional(),
    businessDays: z.number().int().optional(),
    personalDays: z.number().int().optional(),
    taxHomeMaintained: z.string().optional(),
    duplicateLivingCosts: z.string().optional(),
    status: z.string().optional(),
    notes: z.string().optional(),
  }),
});

export const listTrips = createServerFn({ method: "GET" })
  .inputValidator(listTripsSchema)
  .handler(async ({ data }) => {
    return TripService.list(data.workspaceId);
  });

export const updateTrip = createServerFn({ method: "POST" })
  .inputValidator(updateTripSchema)
  .handler(async ({ data }) => {
    return TripService.update(data.id, data.updates);
  });
