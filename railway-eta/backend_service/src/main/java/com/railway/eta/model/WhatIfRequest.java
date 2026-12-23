package com.railway.eta.model;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record WhatIfRequest(@Min(0) @Max(3) Integer weatherSeverity,
                            @DecimalMin("0") @DecimalMax("240") Double precedingTrainGapMin,
                            @DecimalMin("0") @DecimalMax("240") Double holdMin) {}
