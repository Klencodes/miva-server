// services/ExpenseService.js
const Expense = require('../models/Expense');
const { logActivity, ActivityActions } = require('../utils/activityLogger');

class ExpenseService {
  /**
   * Format number to 2 decimal places
   */
  formatCurrency(value) {
    if (value === undefined || value === null || isNaN(value)) return 0;
    return Math.round(value * 100) / 100;
  }

  /**
   * Build match query with common filters
   */
  _buildMatchQuery(filters = {}) {
    const { entity_id, branch_id, start_date, end_date, status, category, search } = filters;
    
    if (!entity_id) {
      throw new Error('ENTITY_ID_REQUIRED');
    }

    const matchQuery = { entity_id };
    
    if (branch_id) {
      matchQuery.branch_id = branch_id;
    }

    if (status) {
      matchQuery.status = status;
    }

    if (category) {
      matchQuery.category = category;
    }

    // Date filter
    if (start_date || end_date) {
      matchQuery.date = {};
      if (start_date) {
        const start = new Date(start_date);
        start.setHours(0, 0, 0, 0);
        matchQuery.date.$gte = start;
      }
      if (end_date) {
        const end = new Date(end_date);
        end.setHours(23, 59, 59, 999);
        matchQuery.date.$lte = end;
      }
    }

    // Search filter
    if (search) {
      matchQuery.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { vendor: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
      ];
    }

    return matchQuery;
  }

  // ==================== CRUD OPERATIONS ====================

  /**
   * Create a new expense
   */
  async createExpense(data, user) {
    try {
      const { entity_id, branch_id, title, amount, category, ...rest } = data;

      if (!entity_id) throw new Error('ENTITY_ID_REQUIRED');
      if (!branch_id) throw new Error('BRANCH_ID_REQUIRED');
      if (!title) throw new Error('TITLE_REQUIRED');
      if (!amount || amount <= 0) throw new Error('AMOUNT_REQUIRED');
      if (!category) throw new Error('CATEGORY_REQUIRED');

      const expense = new Expense({
        entity_id,
        branch_id,
        branch_name: rest.branch_name || 'Unknown Branch',
        title,
        description: rest.description,
        amount: this.formatCurrency(amount),
        category,
        sub_category: rest.sub_category,
        date: rest.date || new Date(),
        payment_method: rest.payment_method || 'cash',
        status: 'pending',
        vendor: rest.vendor,
        vendor_contact: rest.vendor_contact,
        receipt_url: rest.receipt_url,
        created_by: user?.id || 'system',
        metadata: rest.metadata || {},
      });

      await expense.save();

      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.EXPENSE_CREATE,
        description: `Expense created: ${expense.title}`,
        metadata: {
          expense_id: expense.id,
          amount: expense.amount,
          category: expense.category,
          branch_id: expense.branch_id,
          entity_id: expense.entity_id,
        },
        status: 'success',
      });

      return expense.toObject ? expense.toObject() : expense;
    } catch (error) {
      console.error('Error creating expense:', error);
      throw error;
    }
  }

  /**
   * Get expense by ID
   */
  async getExpenseById(id, entityId) {
    try {
      if (!entityId) throw new Error('ENTITY_ID_REQUIRED');

      const query = { id, entity_id: entityId };
      const expense = await Expense.findOne(query);

      if (!expense) {
        throw new Error('EXPENSE_NOT_FOUND');
      }

      return expense.toObject ? expense.toObject() : expense;
    } catch (error) {
      console.error('Error getting expense:', error);
      throw error;
    }
  }

  /**
   * Get expenses with pagination and filters
   */
  async getExpenses(filters = {}, pagination = {}) {
    try {
      const { page = 1, limit = 10, sort_by = 'created_at', sort_order = 'desc' } = pagination;
      
      const matchQuery = this._buildMatchQuery(filters);

      const skip = (page - 1) * limit;
      const sortOptions = {};
      sortOptions[sort_by] = sort_order === 'desc' ? -1 : 1;

      const [expenses, total] = await Promise.all([
        Expense.find(matchQuery)
          .sort(sortOptions)
          .skip(skip)
          .limit(limit)
          .lean(),
        Expense.countDocuments(matchQuery),
      ]);

      return {
        expenses,
        count: total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error) {
      console.error('Error getting expenses:', error);
      throw error;
    }
  }

  /**
   * Update expense
   */
  async updateExpense(id, data, user, entityId) {
    try {
      if (!entityId) throw new Error('ENTITY_ID_REQUIRED');

      const query = { id, entity_id: entityId };
      const expense = await Expense.findOne(query);

      if (!expense) {
        throw new Error('EXPENSE_NOT_FOUND');
      }

      if (expense.status !== 'pending') {
        throw new Error('EXPENSE_NOT_EDITABLE');
      }

      const updatedFields = {};

      if (data.title) updatedFields.title = data.title;
      if (data.description !== undefined) updatedFields.description = data.description;
      if (data.amount !== undefined) updatedFields.amount = this.formatCurrency(data.amount);
      if (data.category) updatedFields.category = data.category;
      if (data.sub_category !== undefined) updatedFields.sub_category = data.sub_category;
      if (data.date) updatedFields.date = data.date;
      if (data.payment_method) updatedFields.payment_method = data.payment_method;
      if (data.vendor !== undefined) updatedFields.vendor = data.vendor;
      if (data.vendor_contact !== undefined) updatedFields.vendor_contact = data.vendor_contact;
      if (data.receipt_url !== undefined) updatedFields.receipt_url = data.receipt_url;
      if (data.metadata) updatedFields.metadata = data.metadata;

      if (data.status && data.status !== expense.status) {
        if (expense.status === 'pending' && data.status === 'paid') {
          updatedFields.status = 'paid';
        } else {
          throw new Error('INVALID_STATUS_TRANSITION');
        }
      }

      const updatedExpense = await Expense.findOneAndUpdate(
        { id },
        { $set: updatedFields },
        { new: true, runValidators: true }
      );

      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.EXPENSE_UPDATE,
        description: `Expense updated: ${updatedExpense.title}`,
        metadata: {
          expense_id: updatedExpense.id,
          status: updatedExpense.status,
          branch_id: updatedExpense.branch_id,
          entity_id: updatedExpense.entity_id,
        },
        status: 'success',
      });

      return updatedExpense.toObject ? updatedExpense.toObject() : updatedExpense;
    } catch (error) {
      console.error('Error updating expense:', error);
      throw error;
    }
  }

  /**
   * Mark expense as paid
   */
  async markExpenseAsPaid(id, user, entityId) {
    try {
      if (!entityId) throw new Error('ENTITY_ID_REQUIRED');

      const query = { id, entity_id: entityId };
      const expense = await Expense.findOne(query);

      if (!expense) {
        throw new Error('EXPENSE_NOT_FOUND');
      }

      if (expense.status !== 'pending') {
        throw new Error('EXPENSE_NOT_PAYABLE');
      }

      const updatedExpense = await Expense.findOneAndUpdate(
        { id },
        { $set: { status: 'paid' } },
        { new: true, runValidators: true }
      );

      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.EXPENSE_PAY,
        description: `Expense marked as paid: ${updatedExpense.title}`,
        metadata: {
          expense_id: updatedExpense.id,
          amount: updatedExpense.amount,
          branch_id: updatedExpense.branch_id,
          entity_id: updatedExpense.entity_id,
        },
        status: 'success',
      });

      return updatedExpense.toObject ? updatedExpense.toObject() : updatedExpense;
    } catch (error) {
      console.error('Error marking expense as paid:', error);
      throw error;
    }
  }

  /**
   * Delete expense
   */
  async deleteExpense(id, user, entityId) {
    try {
      if (!entityId) throw new Error('ENTITY_ID_REQUIRED');

      const query = { id, entity_id: entityId };
      const expense = await Expense.findOne(query);

      if (!expense) {
        throw new Error('EXPENSE_NOT_FOUND');
      }

      if (expense.status !== 'pending') {
        throw new Error('EXPENSE_NOT_DELETABLE');
      }

      await expense.deleteOne();

      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.EXPENSE_DELETE,
        description: `Expense deleted: ${expense.title}`,
        metadata: {
          expense_id: expense.id,
          amount: expense.amount,
          branch_id: expense.branch_id,
          entity_id: expense.entity_id,
        },
        status: 'success',
      });

      return { success: true, message: 'Expense deleted successfully' };
    } catch (error) {
      console.error('Error deleting expense:', error);
      throw error;
    }
  }

  // ==================== COMBINED STATISTICS ====================

  /**
   * Get complete expense statistics including:
   * - Overall stats (total, average, min, max)
   * - Category breakdown
   * - Status breakdown
   * - Monthly trend (optional)
   */
  async getExpenseStats(filters = {}, includeMonthlyTrend = false, months = 12) {
    try {
      const matchQuery = this._buildMatchQuery(filters);

      // Run all aggregations in parallel
      const [statsResult, categoryBreakdown, statusBreakdown, monthlyTrend] = await Promise.all([
        // 1. Overall stats
        Expense.aggregate([
          { $match: matchQuery },
          {
            $group: {
              _id: null,
              total_expenses: { $sum: '$amount' },
              count: { $sum: 1 },
              avg_amount: { $avg: '$amount' },
              max_amount: { $max: '$amount' },
              min_amount: { $min: '$amount' },
              pending_count: {
                $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
              },
              paid_count: {
                $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] }
              },
              pending_amount: {
                $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] }
              },
              paid_amount: {
                $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] }
              }
            },
          },
        ]),

        // 2. Category breakdown
        Expense.aggregate([
          { $match: matchQuery },
          {
            $group: {
              _id: '$category',
              count: { $sum: 1 },
              amount: { $sum: '$amount' },
              pending: {
                $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] }
              },
              paid: {
                $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] }
              }
            },
          },
          { $sort: { amount: -1 } },
        ]),

        // 3. Status breakdown
        Expense.aggregate([
          { $match: matchQuery },
          {
            $group: {
              _id: '$status',
              count: { $sum: 1 },
              amount: { $sum: '$amount' },
            },
          },
        ]),

        // 4. Monthly trend (optional)
        includeMonthlyTrend ? this._getMonthlyTrend(matchQuery, months) : Promise.resolve([]),
      ]);

      // Process overall stats
      const stats = statsResult[0] || {
        total_expenses: 0,
        count: 0,
        avg_amount: 0,
        max_amount: 0,
        min_amount: 0,
        pending_count: 0,
        paid_count: 0,
        pending_amount: 0,
        paid_amount: 0,
      };

      // Process status breakdown
      const statusMap = {
        pending: { status: 'pending', count: 0, amount: 0 },
        paid: { status: 'paid', count: 0, amount: 0 },
      };

      statusBreakdown.forEach(item => {
        if (statusMap[item._id]) {
          statusMap[item._id].count = item.count || 0;
          statusMap[item._id].amount = this.formatCurrency(item.amount || 0);
        }
      });

      // Process category breakdown
      const categories = categoryBreakdown.map(item => ({
        category: item._id || 'Unknown',
        count: item.count || 0,
        amount: this.formatCurrency(item.amount || 0),
        pending: this.formatCurrency(item.pending || 0),
        paid: this.formatCurrency(item.paid || 0),
      }));

      // Build response
      const result = {
        // Overall stats
        total_expenses: this.formatCurrency(stats.total_expenses || 0),
        count: stats.count || 0,
        avg_amount: this.formatCurrency(stats.avg_amount || 0),
        max_amount: this.formatCurrency(stats.max_amount || 0),
        min_amount: this.formatCurrency(stats.min_amount || 0),
        
        // Status breakdown
        pending_count: stats.pending_count || 0,
        paid_count: stats.paid_count || 0,
        pending_amount: this.formatCurrency(stats.pending_amount || 0),
        paid_amount: this.formatCurrency(stats.paid_amount || 0),
        
        // Detailed breakdowns
        by_status: Object.values(statusMap),
        by_category: categories,
        
        // Monthly trend (if requested)
        ...(includeMonthlyTrend && { monthly_trend: monthlyTrend }),
      };

      return result;
    } catch (error) {
      console.error('Error getting expense stats:', error);
      throw error;
    }
  }

  /**
   * Get monthly trend (helper method)
   */
  async _getMonthlyTrend(matchQuery, months = 12) {
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);
    startDate.setHours(0, 0, 0, 0);

    const queryWithDate = {
      ...matchQuery,
      date: {
        ...(matchQuery.date || {}),
        $gte: startDate,
      },
    };

    const trend = await Expense.aggregate([
      { $match: queryWithDate },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' },
          },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
          pending: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] }
          },
          paid: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] }
          },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    return trend.map(item => ({
      month: `${monthNames[item._id.month - 1]} ${item._id.year}`,
      total: this.formatCurrency(item.total || 0),
      count: item.count || 0,
      pending: this.formatCurrency(item.pending || 0),
      paid: this.formatCurrency(item.paid || 0),
    }));
  }

  // ==================== ADDITIONAL STATS ====================

  /**
   * Get expense summary by branch
   */
  async getExpenseSummaryByBranch(filters = {}) {
    try {
      const matchQuery = this._buildMatchQuery(filters);

      const summary = await Expense.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$branch_id',
            branch_name: { $first: '$branch_name' },
            total_expenses: { $sum: '$amount' },
            count: { $sum: 1 },
            pending_count: {
              $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
            },
            paid_count: {
              $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] }
            },
            pending_amount: {
              $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] }
            },
            paid_amount: {
              $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] }
            },
          },
        },
        { $sort: { total_expenses: -1 } },
      ]);

      return summary.map(item => ({
        branch_id: item._id,
        branch_name: item.branch_name || 'Unknown Branch',
        total_expenses: this.formatCurrency(item.total_expenses || 0),
        count: item.count || 0,
        pending_count: item.pending_count || 0,
        paid_count: item.paid_count || 0,
        pending_amount: this.formatCurrency(item.pending_amount || 0),
        paid_amount: this.formatCurrency(item.paid_amount || 0),
      }));
    } catch (error) {
      console.error('Error getting expense summary by branch:', error);
      throw error;
    }
  }

  /**
   * Get expenses by vendor
   */
  async getExpensesByVendor(filters = {}) {
    try {
      const matchQuery = this._buildMatchQuery(filters);

      const vendorStats = await Expense.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$vendor',
            total_spent: { $sum: '$amount' },
            count: { $sum: 1 },
            pending: {
              $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] }
            },
            paid: {
              $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$amount', 0] }
            },
          },
        },
        { $sort: { total_spent: -1 } },
      ]);

      return vendorStats.map(item => ({
        vendor: item._id || 'Unknown',
        total_spent: this.formatCurrency(item.total_spent || 0),
        count: item.count || 0,
        pending: this.formatCurrency(item.pending || 0),
        paid: this.formatCurrency(item.paid || 0),
      }));
    } catch (error) {
      console.error('Error getting expenses by vendor:', error);
      throw error;
    }
  }

  /**
   * Get expense options (categories, statuses, payment methods)
   */
  async getExpenseOptions() {
    try {
      const categories = Expense.getCategories ? Expense.getCategories() : [
        'Office Supplies',
        'Utilities',
        'Rent',
        'Salaries',
        'Marketing',
        'Transport',
        'Equipment',
        'Food & Drinks',
        'Software',
        'Maintenance',
        'Insurance',
        'Travel',
        'Training',
        'Other',
      ];

      const statuses = ['pending', 'paid'];
      const paymentMethods = ['cash', 'bank', 'mobile_money', 'credit_card'];

      return {
        categories,
        statuses,
        payment_methods: paymentMethods,
      };
    } catch (error) {
      console.error('Error getting expense options:', error);
      throw error;
    }
  }
}

module.exports = new ExpenseService();