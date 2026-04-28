export default function MessagesPage() {
  return (
    <div className="h-[calc(100vh-8rem)] flex border border-gray-200 rounded-lg shadow-sm overflow-hidden bg-white">
      {/* Threads Sidebar */}
      <div className="w-1/3 border-r border-gray-200 bg-gray-50 flex flex-col">
        <div className="p-4 border-b border-gray-200 bg-white">
          <h2 className="text-lg font-bold text-gray-900">Messages</h2>
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="p-4 border-b border-gray-200 bg-indigo-50 cursor-pointer">
            <div className="flex justify-between items-baseline mb-1">
              <h3 className="text-sm font-semibold text-gray-900">Shenzhen Energy Co.</h3>
              <span className="text-xs text-gray-500">10:42 AM</span>
            </div>
            <p className="text-xs text-gray-600 truncate">Regarding RFQ-104: We can meet the target cost if MOQ is 5000.</p>
          </div>
          <div className="p-4 border-b border-gray-200 hover:bg-gray-100 cursor-pointer">
            <div className="flex justify-between items-baseline mb-1">
              <h3 className="text-sm font-medium text-gray-900">Internal Procurement Team</h3>
              <span className="text-xs text-gray-500">Yesterday</span>
            </div>
            <p className="text-xs text-gray-600 truncate">Did we get the approval for the display module?</p>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="w-2/3 flex flex-col">
        <div className="p-4 border-b border-gray-200 bg-white flex justify-between items-center">
          <h3 className="text-lg font-medium text-gray-900">Shenzhen Energy Co. (RFQ-104)</h3>
          <button className="text-sm text-indigo-600 font-medium hover:text-indigo-800">View RFQ</button>
        </div>

        <div className="flex-1 p-4 overflow-y-auto bg-gray-50 space-y-4">
          <div className="flex justify-end">
            <div className="bg-indigo-600 text-white rounded-lg p-3 max-w-md">
              <p className="text-sm">Hi, reviewing your quote for the battery pack. Is there any flexibility on the lead time?</p>
              <span className="text-xs text-indigo-200 mt-1 block text-right">10:30 AM</span>
            </div>
          </div>
          <div className="flex justify-start">
            <div className="bg-white border border-gray-200 text-gray-900 rounded-lg p-3 max-w-md">
              <p className="text-sm">Regarding RFQ-104: We can meet the target cost if MOQ is 5000. Lead time would be 14 days strict.</p>
              <span className="text-xs text-gray-400 mt-1 block">10:42 AM</span>
            </div>
          </div>
        </div>

        <div className="p-4 bg-white border-t border-gray-200">
          <div className="flex space-x-3">
            <input
              type="text"
              placeholder="Type your message..."
              className="flex-1 border border-gray-300 rounded-md px-4 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
            <button className="bg-indigo-600 text-white px-4 py-2 rounded-md hover:bg-indigo-700 font-medium text-sm">
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
